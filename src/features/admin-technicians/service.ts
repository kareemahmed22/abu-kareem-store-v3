import "server-only";

import { randomUUID } from "node:crypto";

import { z } from "zod";

import { isTechnicianPhotoPath, TECHNICIAN_PHOTOS_BUCKET } from "@/features/technicians/photo-rules";
import type { createClient } from "@/lib/supabase/server";

import { type TechnicianFieldErrors, type TechnicianFormValues, parseTechnicianForm, slugify } from "./schema";
import type { TechnicianFormState, TechnicianLinkStatus } from "./types";

type Db = Awaited<ReturnType<typeof createClient>>;
type DbError = { code?: string; message?: string } | null;

export const technicianAdminMessages = {
  fix: "راجع الحقول المحددة ثم حاول مرة أخرى.",
  generic: "تعذر إتمام العملية. حاول مرة أخرى بعد قليل.",
  forbidden:
    "ليست لديك صلاحية لهذه العملية: إضافة الفنيين وربط حساباتهم للمالك أو مدير المحل بس. ادخل بحساب له صلاحية إدارة وحاول تاني.",
  notFound: "الفني غير موجود، أو لا تملك صلاحية الوصول إليه.",
  slugTaken: "هذا الرابط مستخدم لفني آخر. اختر رابطًا مختلفًا.",
  saved: "تم حفظ التغييرات.",
  confirmDelete: "أكّد الحذف النهائي أولًا.",
  hidden: "تم إخفاء الفني من العرض.",
  shown: "تم إظهار الفني في العرض.",
  emailPendingTaken:
    "الإيميل ده محفوظ كربط معلّق لفني تاني بالفعل. راجع قائمة الفنيين، أو اكتب إيميلًا مختلفًا.",
  emailAccountLinked:
    "الحساب صاحب الإيميل ده مربوط بسجل فني تاني بالفعل، فلا يمكن ربطه هنا. لو الربط التاني غلط، المالك يفكه من صفحة «الحسابات والصلاحيات» بتغيير دور الحساب، وبعدين اربطه هنا.",
  emailRecordLinked:
    "الفني ده مربوط بحساب بالفعل، فلا يمكن تغيير إيميله من هنا. تغيير الحساب أو فك الربط من صفحة «الحسابات والصلاحيات» للمالك.",
  emailSelf: "ده إيميل حسابك أنت، فلا يمكن ربطه بسجل فني. اكتب إيميل الفني نفسه.",
  emailShopAccount:
    "الإيميل ده حساب مالك أو مدير محل، فلا يمكن تحويله لفني من هنا. غيّر دوره من صفحة «الحسابات والصلاحيات» الأول لو ده قصدك.",
  emailInactive:
    "الحساب صاحب الإيميل ده موقوف. فعّله من صفحة «الحسابات والصلاحيات» الأول، وبعدين اربطه.",
  emailInvalid: "اكتب بريدًا إلكترونيًا صحيحًا، أو اتركه فارغًا.",
  createdLinked: "تمت إضافة الفني وربط حسابه، وبقى دوره فني على طول.",
  createdPending:
    "تمت إضافة الفني، وإيميله محفوظ كربط معلّق: لسه مفيش حساب مؤكد بالإيميل ده، فأول ما الفني يسجل بنفس الإيميل ويأكده (الدخول بجوجل بيأكد على طول) هيتربط تلقائيًا وياخد دور فني. لو هو مسجل أصلًا، اتأكد إن الإيميل مكتوب هنا زي إيميل تسجيله بالظبط.",
  createdNone: "تمت إضافة الفني من غير حساب. تقدر تضيف إيميله في أي وقت عشان يتربط بحسابه.",
  savedLinked: "تم حفظ التغييرات، وحساب الفني مربوط.",
  savedPending:
    "تم حفظ التغييرات. الإيميل محفوظ كربط معلّق: لسه مفيش حساب مؤكد بالإيميل ده، فأول ما الفني يسجل بنفس الإيميل ويأكده (الدخول بجوجل بيأكد على طول) هيتربط تلقائيًا. لو هو مسجل أصلًا، اتأكد إن الإيميل مكتوب هنا زي إيميل تسجيله بالظبط.",
  linkFailedAfterSave: "اتحفظت بيانات الفني، بس ربط الحساب ما تمش.",
  linkNotActivated:
    "ربط الفني بحسابه لسه مش مفعّل على قاعدة البيانات: ميجريشن ربط الفنيين (20261231130000_technician_pending_account_link.sql) لسه ما اتطبقش على Supabase، فالإضافة ما اتحفظتش. طبّق الميجريشن الأول وبعدين جرّب تاني.",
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

/**
 * The link RPCs refuse with stable machine messages; map them to the email
 * field, never echo them. Returns null when the error is not a link refusal.
 */
function linkFailure(
  scope: string,
  error: DbError,
  values?: TechnicianFormValues,
): TechnicianFormState | null {
  const code = error?.message ?? "";
  const emailError = (message: string) => failure(values, { email: message }, messages.fix);
  // The app shipped before its database migration was applied: the link RPC
  // (or the pending_email column) does not exist yet. Say so plainly instead
  // of a generic failure the owner cannot act on.
  if (
    error?.code === "PGRST202" ||
    error?.code === "PGRST204" ||
    error?.code === "42883" ||
    error?.code === "42703" ||
    code.includes("could not find the function") ||
    code.includes("schema cache")
  ) {
    logDbError(scope, error);
    return failure(values, {}, messages.linkNotActivated);
  }
  if (code.includes("pending_email_taken") || code.includes("technicians_pending_email_key")) {
    logDbError(scope, error);
    return emailError(messages.emailPendingTaken);
  }
  if (code.includes("account_already_linked") || code.includes("technicians_profile_id_key")) {
    logDbError(scope, error);
    return emailError(messages.emailAccountLinked);
  }
  if (code.includes("technician_already_linked")) {
    logDbError(scope, error);
    return emailError(messages.emailRecordLinked);
  }
  if (code.includes("cannot_modify_self")) {
    logDbError(scope, error);
    return emailError(messages.emailSelf);
  }
  if (code.includes("cannot_modify_owner") || code.includes("account_is_admin")) {
    logDbError(scope, error);
    return emailError(messages.emailShopAccount);
  }
  if (code.includes("account_inactive")) {
    logDbError(scope, error);
    return emailError(messages.emailInactive);
  }
  if (code.includes("email_invalid")) {
    logDbError(scope, error);
    return emailError(messages.emailInvalid);
  }
  if (code.includes("technician_not_found")) {
    logDbError(scope, error);
    return failure(values, {}, messages.notFound);
  }
  return null;
}

const linkRowSchema = z.object({
  technician_id: z.uuid(),
  link_status: z.enum(["linked", "pending", "none"]),
});

function slugCandidates(name: string) {
  const base = slugify(name) || "technician";
  const suffix = () => randomUUID().slice(0, 4);
  return [base, `${base}-${suffix()}`, `${base}-${suffix()}`, `${base}-${randomUUID().slice(0, 8)}`];
}

export type CreateTechnicianResult =
  | { ok: true; id: string; linkStatus: TechnicianLinkStatus }
  | { ok: false; state: TechnicianFormState };

/**
 * Create the record and its account link in one RPC transaction: a confirmed
 * account with the typed email is linked and given the technician role at
 * once, an unregistered email is saved as a pending link the registration
 * trigger claims later, and a refused link leaves no half-added record.
 * Owner and manager both pass the RPC's active-admin check.
 */
export async function createTechnicianRecord(db: Db, source: FormData): Promise<CreateTechnicianResult> {
  const parsed = parseTechnicianForm(source);
  if (!parsed.ok) return { ok: false, state: failure(parsed.values, parsed.fieldErrors, messages.fix) };
  const { data, values } = parsed;

  // A typed slug is used as given; otherwise try generated ones until one is free.
  for (const slug of data.slug ? [data.slug] : slugCandidates(data.name)) {
    const { data: rows, error } = await db.rpc("create_technician_with_account_link", {
      p_name: data.name,
      p_slug: slug,
      p_phone: data.phone,
      p_whatsapp: data.whatsapp,
      p_description: data.description,
      p_specialties: data.specialties,
      p_service_areas: data.serviceAreas,
      p_is_published: data.isPublished,
      p_email: data.email,
    });
    if (!error) {
      const row = z.array(linkRowSchema).safeParse(rows ?? []);
      if (row.success && row.data[0]) {
        return { ok: true, id: row.data[0].technician_id, linkStatus: row.data[0].link_status };
      }
      logDbError("create technician: unexpected rpc result", null);
      return { ok: false, state: failure(values, {}, messages.generic) };
    }
    const link = linkFailure("create technician link", error, values);
    if (link) return { ok: false, state: link };
    if (error.code === "23505") {
      // The only unique left is the slug.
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

  // The account email goes through its own guarded RPC: link a confirmed
  // account now, save a pending email, or clear it. Re-saving a linked
  // technician's own email is a no-op inside the RPC.
  const { data: linkRows, error: linkError } = await db.rpc("set_technician_account_email", {
    p_technician_id: id,
    p_email: data.email,
  });
  if (linkError) {
    const link = linkFailure("update technician link", linkError, values);
    if (link) {
      const detail = link.fieldErrors?.email ?? (link.message !== messages.fix ? link.message : "");
      return { ...link, message: `${messages.linkFailedAfterSave} ${detail ?? ""}`.trim() };
    }
    return dbFailure("update technician link", linkError, values);
  }
  const row = z.array(linkRowSchema).safeParse(linkRows ?? []);
  const linkStatus = row.success ? (row.data[0]?.link_status ?? "none") : "none";

  return {
    status: "success",
    message:
      linkStatus === "linked"
        ? messages.savedLinked
        : linkStatus === "pending"
          ? messages.savedPending
          : messages.saved,
    values,
    linkStatus,
  };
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
