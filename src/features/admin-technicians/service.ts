import "server-only";

import { randomUUID } from "node:crypto";

import { z } from "zod";

import { isTechnicianPhotoPath, TECHNICIAN_PHOTOS_BUCKET } from "@/features/technicians/photo-rules";
import type { createClient } from "@/lib/supabase/server";

import { type TechnicianFieldErrors, type TechnicianFormValues, parseTechnicianForm, slugify } from "./schema";
import type { TechnicianFormState } from "./types";

type Db = Awaited<ReturnType<typeof createClient>>;
type DbError = { code?: string; message?: string } | null;

export const technicianAdminMessages = {
  fix: "راجع الحقول المحددة ثم حاول مرة أخرى.",
  generic: "تعذر إتمام العملية. حاول مرة أخرى بعد قليل.",
  forbidden: "ليست لديك صلاحية لهذه العملية.",
  notFound: "الفني غير موجود، أو لا تملك صلاحية الوصول إليه.",
  slugTaken: "هذا الرابط مستخدم لفني آخر. اختر رابطًا مختلفًا.",
  saved: "تم حفظ التغييرات.",
  confirmDelete: "أكّد الحذف النهائي أولًا.",
  hidden: "تم إخفاء الفني من العرض.",
  shown: "تم إظهار الفني في العرض.",
} as const;

/** Only the error class and message reach the log: never request data (phone numbers included). */
function logDbError(scope: string, error: DbError) {
  console.error(`[admin-technicians] ${scope}`, { code: error?.code, message: error?.message });
}

const uuid = z.uuid();
const messages = technicianAdminMessages;

function failure(
  values: TechnicianFormValues | undefined,
  fieldErrors: TechnicianFieldErrors,
  message: string,
): TechnicianFormState {
  return { status: "error", message, fieldErrors, values };
}

function dbFailure(scope: string, error: DbError, values?: TechnicianFormValues): TechnicianFormState {
  logDbError(scope, error);
  if (error?.code === "42501") return failure(values, {}, messages.forbidden);
  if (error?.code === "23514") return failure(values, {}, messages.fix);
  return failure(values, {}, messages.generic);
}

function slugCandidates(name: string) {
  const base = slugify(name) || "technician";
  const suffix = () => randomUUID().slice(0, 4);
  return [base, `${base}-${suffix()}`, `${base}-${suffix()}`, `${base}-${randomUUID().slice(0, 8)}`];
}

export type CreateTechnicianResult = { ok: true; id: string } | { ok: false; state: TechnicianFormState };

export async function createTechnicianRecord(db: Db, source: FormData): Promise<CreateTechnicianResult> {
  const parsed = parseTechnicianForm(source);
  if (!parsed.ok) return { ok: false, state: failure(parsed.values, parsed.fieldErrors, messages.fix) };
  const { data, values } = parsed;

  // A typed slug is used as given; otherwise try generated ones until one is free.
  for (const slug of data.slug ? [data.slug] : slugCandidates(data.name)) {
    const { data: row, error } = await db
      .from("technicians")
      .insert({
        name: data.name,
        slug,
        phone: data.phone,
        whatsapp: data.whatsapp,
        description: data.description,
        specialties: data.specialties,
        service_areas: data.serviceAreas,
        is_active: data.isActive,
        is_published: data.isPublished,
        sort_order: data.sortOrder,
      })
      .select("id")
      .single();
    if (!error && row) return { ok: true, id: row.id };
    if (error?.code === "23505") {
      if (data.slug) return { ok: false, state: failure(values, { slug: messages.slugTaken }, messages.fix) };
      continue;
    }
    return { ok: false, state: dbFailure("create technician", error, values) };
  }
  return { ok: false, state: failure(values, { slug: messages.slugTaken }, messages.fix) };
}

export async function updateTechnicianRecord(db: Db, id: string, source: FormData): Promise<TechnicianFormState> {
  if (!uuid.safeParse(id).success) return failure(undefined, {}, messages.notFound);
  const parsed = parseTechnicianForm(source);
  if (!parsed.ok) return failure(parsed.values, parsed.fieldErrors, messages.fix);
  const { data, values } = parsed;

  const { data: rows, error } = await db
    .from("technicians")
    .update({
      name: data.name,
      // A blank slug keeps the current address: links to the technician keep working.
      ...(data.slug ? { slug: data.slug } : {}),
      phone: data.phone,
      whatsapp: data.whatsapp,
      description: data.description,
      specialties: data.specialties,
      service_areas: data.serviceAreas,
      is_active: data.isActive,
      is_published: data.isPublished,
      sort_order: data.sortOrder,
    })
    .eq("id", id)
    .select("id");
  if (error?.code === "23505") return failure(values, { slug: messages.slugTaken }, messages.fix);
  if (error) return dbFailure("update technician", error, values);
  if (!rows || rows.length === 0) return failure(values, {}, messages.notFound);

  return { status: "success", message: messages.saved, values };
}

/**
 * Hide or show a technician in the directory without touching anything else:
 * hiding unpublishes the row (it stays here, ready to show again), showing
 * publishes it. A deactivated technician stays hidden either way.
 */
export async function setTechnicianPublishedRecord(
  db: Db,
  id: string,
  published: boolean,
): Promise<TechnicianFormState> {
  if (!uuid.safeParse(id).success) return failure(undefined, {}, messages.notFound);
  const { data: rows, error } = await db
    .from("technicians")
    .update({ is_published: published })
    .eq("id", id)
    .select("id");
  if (error) return dbFailure("set published", error);
  if (!rows || rows.length === 0) return failure(undefined, {}, messages.notFound);
  return { status: "success", message: published ? messages.shown : messages.hidden };
}

/**
 * Permanent, published or draft alike: the confirmation dialog is the guard,
 * and it names the technician. The photo files go first -- the published one
 * and any proposed one waiting for approval -- so nothing is orphaned; the
 * change requests themselves cascade away with the record.
 */
export async function deleteTechnicianRecord(db: Db, id: string, confirmed: boolean): Promise<TechnicianFormState> {
  if (!confirmed) return failure(undefined, {}, messages.confirmDelete);
  if (!uuid.safeParse(id).success) return failure(undefined, {}, messages.notFound);

  const { data: technician, error } = await db
    .from("technicians")
    .select("id, photo_path")
    .eq("id", id)
    .maybeSingle();
  if (error) return dbFailure("delete: lookup", error);
  if (!technician) return failure(undefined, {}, messages.notFound);

  const { data: pending, error: pendingError } = await db
    .from("technician_change_requests")
    .select("new_photo_path")
    .eq("technician_id", id)
    .eq("status", "pending")
    .maybeSingle();
  if (pendingError) return dbFailure("delete: pending change", pendingError);

  const photoPaths = [technician.photo_path, pending?.new_photo_path].filter(
    (path): path is string => Boolean(path),
  );
  for (const path of photoPaths) {
    if (!isTechnicianPhotoPath(id, path)) {
      console.error("[admin-technicians] delete: refusing unsafe photo path", { technicianId: id });
      return failure(undefined, {}, messages.generic);
    }
  }
  if (photoPaths.length > 0) {
    const removed = await db.storage.from(TECHNICIAN_PHOTOS_BUCKET).remove([...new Set(photoPaths)]);
    if (removed.error) {
      logDbError("delete: photo remove", { message: removed.error.message });
      return failure(undefined, {}, messages.generic);
    }
  }

  const { data: rows, error: deleteError } = await db.from("technicians").delete().eq("id", id).select("id");
  if (deleteError) return dbFailure("delete technician", deleteError);
  if (!rows || rows.length === 0) return failure(undefined, {}, messages.notFound);
  return { status: "success", message: "تم حذف الفني." };
}
