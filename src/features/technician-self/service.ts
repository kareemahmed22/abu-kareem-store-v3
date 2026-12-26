import "server-only";

import {
  abandonTechnicianPhotoUploadRecord,
  deleteTechnicianPhotoRecord,
  finalizeTechnicianPhotoUploadRecord,
  requestTechnicianPhotoUploadRecord,
  type TechnicianPhotoTicket,
} from "@/features/admin-technicians/photo-service";
import type { TechnicianPhotoState } from "@/features/admin-technicians/types";
import { signImagePaths } from "@/features/products/image-urls";
import { TECHNICIAN_PHOTOS_BUCKET } from "@/features/technicians/photo-rules";
import type { createClient } from "@/lib/supabase/server";

import { parseTechnicianSelfForm } from "./schema";
import type { OwnTechnician, TechnicianSelfFormState } from "./types";

type Db = Awaited<ReturnType<typeof createClient>>;
type DbError = { code?: string; message?: string } | null;

export const technicianSelfMessages = {
  fix: "راجع الحقول المحددة ثم حاول مرة أخرى.",
  generic: "تعذر إتمام العملية. حاول مرة أخرى بعد قليل.",
  forbidden: "ليست لديك صلاحية لهذه العملية.",
  notLinked:
    "حسابك مش مربوط بسجل فني لسه. كلم مالك المحل يربط حسابك بسجل الفني من صفحة «الحسابات والصلاحيات»، وبعدها هتقدر تعدّل بياناتك وصورتك من هنا.",
  saved: "تم حفظ بياناتك.",
} as const;

const messages = technicianSelfMessages;

/** Only the error class and message reach the log: never request data. */
function logDbError(scope: string, error: DbError) {
  console.error(`[technician-self] ${scope}`, { code: error?.code, message: error?.message });
}

const columns =
  "id, slug, name, phone, whatsapp, description, specialties, service_areas, is_active, is_published, photo_path";

type Row = {
  id: string;
  slug: string;
  name: string;
  phone: string;
  whatsapp: string | null;
  description: string | null;
  specialties: string[];
  service_areas: string[];
  is_active: boolean;
  is_published: boolean;
  photo_path: string | null;
};

/**
 * The record linked to this account, or null when the owner has not linked
 * one yet. RLS returns the row only to its linked, active technician (or an
 * admin), so a forged user id still reads nothing of anyone else's.
 */
export async function getOwnTechnician(db: Db, userId: string): Promise<OwnTechnician | null> {
  const { data, error } = await db
    .from("technicians")
    .select(columns)
    .eq("profile_id", userId)
    .maybeSingle();
  if (error) {
    logDbError("get own technician", error);
    throw new Error("Could not load the technician record");
  }
  if (!data) return null;
  const row = data as Row;
  let photoUrl: string | null = null;
  if (row.photo_path) {
    const urls = await signImagePaths(db, [row.photo_path], TECHNICIAN_PHOTOS_BUCKET);
    photoUrl = urls.get(row.photo_path) ?? null;
  }
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    phone: row.phone,
    whatsapp: row.whatsapp,
    description: row.description,
    specialties: row.specialties,
    serviceAreas: row.service_areas,
    isActive: row.is_active,
    isPublished: row.is_published,
    photoPath: row.photo_path,
    photoUrl,
  };
}

/**
 * Edit the caller's own record. The update is keyed by `profile_id`, never by
 * a technician id from the browser, and sends only the self-service columns;
 * RLS and the database trigger enforce the same limits again.
 */
export async function updateOwnTechnicianRecord(
  db: Db,
  userId: string,
  source: FormData,
): Promise<TechnicianSelfFormState> {
  const parsed = parseTechnicianSelfForm(source);
  if (!parsed.ok) {
    return { status: "error", message: messages.fix, fieldErrors: parsed.fieldErrors, values: parsed.values };
  }
  const { data, values } = parsed;

  const { data: rows, error } = await db
    .from("technicians")
    .update({
      name: data.name,
      description: data.description,
      specialties: data.specialties,
      service_areas: data.serviceAreas,
    })
    .eq("profile_id", userId)
    .select("id");
  if (error) {
    logDbError("update own technician", error);
    return {
      status: "error",
      message: error.code === "42501" ? messages.forbidden : messages.generic,
      values,
    };
  }
  if (!rows || rows.length === 0) {
    return { status: "error", message: messages.notLinked, values };
  }
  return { status: "success", message: messages.saved, values };
}

/**
 * Photo steps for the caller's own record. The technician id is resolved
 * from the link on every step, so the browser never names a record; the
 * shared photo service and the Storage policies then keep every file inside
 * that record's folder.
 */
async function ownTechnicianId(db: Db, userId: string): Promise<string | null> {
  const { data, error } = await db
    .from("technicians")
    .select("id")
    .eq("profile_id", userId)
    .maybeSingle();
  if (error) {
    logDbError("resolve own technician", error);
    return null;
  }
  return data?.id ?? null;
}

export async function requestOwnTechnicianPhotoUploadRecord(
  db: Db,
  userId: string,
  input: unknown,
): Promise<TechnicianPhotoTicket> {
  const technicianId = await ownTechnicianId(db, userId);
  if (!technicianId) return { ok: false, message: messages.notLinked };
  return requestTechnicianPhotoUploadRecord(db, technicianId, input);
}

export async function finalizeOwnTechnicianPhotoUploadRecord(
  db: Db,
  userId: string,
  input: unknown,
): Promise<TechnicianPhotoState> {
  const technicianId = await ownTechnicianId(db, userId);
  if (!technicianId) return { status: "error", message: messages.notLinked, count: 0 };
  return finalizeTechnicianPhotoUploadRecord(db, technicianId, input);
}

export async function abandonOwnTechnicianPhotoUploadRecord(
  db: Db,
  userId: string,
  input: unknown,
): Promise<TechnicianPhotoState> {
  const technicianId = await ownTechnicianId(db, userId);
  if (!technicianId) return { status: "error", message: messages.notLinked, count: 0 };
  return abandonTechnicianPhotoUploadRecord(db, technicianId, input);
}

export async function deleteOwnTechnicianPhotoRecord(
  db: Db,
  userId: string,
): Promise<TechnicianPhotoState> {
  const technicianId = await ownTechnicianId(db, userId);
  if (!technicianId) return { status: "error", message: messages.notLinked, count: 0 };
  return deleteTechnicianPhotoRecord(db, technicianId);
}
