import "server-only";

import { z } from "zod";

import { technicianPhotoMessages } from "@/features/admin-technicians/photo-service";
import type { TechnicianPhotoState } from "@/features/admin-technicians/types";
import {
  checkImageBytes,
  imageMessages,
  MAX_IMAGE_BYTES,
} from "@/features/products/image-rules";
import { signImagePaths } from "@/features/products/image-urls";
import {
  isTechnicianPhotoPath,
  TECHNICIAN_PHOTOS_BUCKET,
} from "@/features/technicians/photo-rules";
import type { createClient } from "@/lib/supabase/server";

import type {
  OwnPendingChange,
  PendingTechnicianChange,
  PhotoChange,
  ReviewState,
} from "./types";

type Db = Awaited<ReturnType<typeof createClient>>;
type DbError = { code?: string; message?: string } | null;

export const technicianChangeMessages = {
  generic: "تعذر إتمام العملية. حاول مرة أخرى بعد قليل.",
  forbidden: "ليست لديك صلاحية لهذه العملية.",
  notLinked:
    "حسابك مش مربوط بسجل فني لسه. كلم مالك المحل يربط حسابك بسجل الفني من صفحة «الحسابات والصلاحيات»، وبعدها هتقدر تعدّل صورتك ونبذتك ورقم تليفونك من هنا.",
  submitted: "اتبعت طلب التعديل لمالك المحل، وهيظهر في الموقع بعد موافقته.",
  updated: "اتحدّث طلب التعديل اللي في انتظار موافقة مالك المحل.",
  nothingToChange: "مفيش تغيير عن بياناتك الحالية، فمفيش طلب يتبعت.",
  withdrawn: "اتلغى طلب التعديل، وبياناتك الحالية زي ما هي.",
  noPending: "مفيش طلب تعديل في الانتظار دلوقتي.",
  photoSubmitted: "اترفعت الصورة الجديدة وبقت في انتظار موافقة مالك المحل، والصورة الحالية لسه ظاهرة.",
  photoRemovalSubmitted: "اتبعت طلب حذف الصورة لمالك المحل، والصورة الحالية لسه ظاهرة لحد ما يوافق.",
  noPhoto: "مفيش صورة محفوظة دلوقتي.",
  approved: "تمت الموافقة، والتعديل بقى ظاهر في الموقع.",
  rejected: "تم رفض طلب التعديل، وبيانات الفني زي ما هي.",
  alreadyReviewed: "الطلب ده اتراجع خلاص، حدّث الصفحة عشان تشوف أحدث الطلبات.",
  cleanupLeft: "بس تعذر حذف ملف الصورة القديمة من التخزين.",
} as const;

const messages = technicianChangeMessages;
const uuid = z.uuid();

/** Only the error class and message reach the log: never request data. */
function logDbError(scope: string, error: DbError) {
  console.error(`[technician-changes] ${scope}`, { code: error?.code, message: error?.message });
}

type OwnRecord = {
  id: string;
  description: string | null;
  phone: string;
  photo_path: string | null;
};

/**
 * The record linked to this account, resolved from the link on every call so
 * the browser never names a record. RLS returns it only to its linked, active
 * technician (or an admin).
 */
async function ownRecord(db: Db, userId: string): Promise<OwnRecord | null> {
  const { data, error } = await db
    .from("technicians")
    .select("id, description, phone, photo_path")
    .eq("profile_id", userId)
    .maybeSingle();
  if (error) {
    logDbError("resolve own technician", error);
    return null;
  }
  return data;
}

const requestColumns =
  "id, technician_id, description_changed, new_description, phone_changed, new_phone, photo_change, new_photo_path, created_at, updated_at";

type RequestRow = {
  id: string;
  technician_id: string;
  description_changed: boolean;
  new_description: string | null;
  phone_changed: boolean;
  new_phone: string | null;
  photo_change: PhotoChange;
  new_photo_path: string | null;
  created_at: string;
  updated_at: string;
};

async function pendingRow(db: Db, technicianId: string): Promise<RequestRow | null> {
  const { data, error } = await db
    .from("technician_change_requests")
    .select(requestColumns)
    .eq("technician_id", technicianId)
    .eq("status", "pending")
    .maybeSingle();
  if (error) {
    logDbError("pending lookup", error);
    return null;
  }
  return data as RequestRow | null;
}

/** The caller's pending proposal for their page, with a signed photo preview. */
export async function getOwnPendingChange(
  db: Db,
  technicianId: string,
): Promise<OwnPendingChange | null> {
  const row = await pendingRow(db, technicianId);
  if (!row) return null;
  let newPhotoUrl: string | null = null;
  if (row.new_photo_path) {
    const urls = await signImagePaths(db, [row.new_photo_path], TECHNICIAN_PHOTOS_BUCKET);
    newPhotoUrl = urls.get(row.new_photo_path) ?? null;
  }
  return {
    id: row.id,
    descriptionChanged: row.description_changed,
    newDescription: row.new_description,
    phoneChanged: row.phone_changed,
    newPhone: row.new_phone,
    photoChange: row.photo_change,
    newPhotoPath: row.new_photo_path,
    newPhotoUrl,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

type Proposal = {
  description_changed: boolean;
  new_description: string | null;
  phone_changed: boolean;
  new_phone: string | null;
  photo_change: PhotoChange;
  new_photo_path: string | null;
};

const emptyProposal = (): Proposal => ({
  description_changed: false,
  new_description: null,
  phone_changed: false,
  new_phone: null,
  photo_change: "none",
  new_photo_path: null,
});

const proposalOf = (row: RequestRow): Proposal => ({
  description_changed: row.description_changed,
  new_description: row.new_description,
  phone_changed: row.phone_changed,
  new_phone: row.new_phone,
  photo_change: row.photo_change,
  new_photo_path: row.new_photo_path,
});

/**
 * A proposal that matches the published record is no proposal: those parts
 * drop out, and when nothing is left the pending request itself goes away
 * instead of asking the owner to approve the status quo.
 */
function normalize(proposal: Proposal, current: OwnRecord): Proposal {
  const next = { ...proposal };
  if (next.description_changed && next.new_description === current.description) {
    next.description_changed = false;
    next.new_description = null;
  }
  if (next.phone_changed && next.new_phone === current.phone) {
    next.phone_changed = false;
    next.new_phone = null;
  }
  if (next.photo_change === "replace" && next.new_photo_path === current.photo_path) {
    next.photo_change = "none";
    next.new_photo_path = null;
  }
  if (next.photo_change === "remove" && current.photo_path === null) {
    next.photo_change = "none";
  }
  return next;
}

const isEmpty = (proposal: Proposal) =>
  !proposal.description_changed && !proposal.phone_changed && proposal.photo_change === "none";

type SaveOutcome =
  | { ok: true; created: boolean; cleared: boolean }
  | { ok: false; message: string };

/**
 * Merges one edit (bio/phone, or a photo) into the technician's single
 * pending request, preserving the parts they proposed earlier. A proposed
 * photo file that this edit supersedes is removed from Storage; the
 * published photo is never touched here.
 */
async function saveProposal(
  db: Db,
  userId: string,
  current: OwnRecord,
  patch: Partial<Proposal>,
): Promise<SaveOutcome> {
  const existing = await pendingRow(db, current.id);
  const before = existing ? proposalOf(existing) : emptyProposal();
  const next = normalize({ ...before, ...patch }, current);

  // The previously proposed file is obsolete when the proposal no longer
  // points at it (replaced again, withdrawn, or back to the published one).
  const obsoletePhoto =
    before.new_photo_path &&
    before.new_photo_path !== next.new_photo_path &&
    before.new_photo_path !== current.photo_path
      ? before.new_photo_path
      : null;
  const removeObsolete = async () => {
    if (!obsoletePhoto || !isTechnicianPhotoPath(current.id, obsoletePhoto)) return;
    const removed = await db.storage.from(TECHNICIAN_PHOTOS_BUCKET).remove([obsoletePhoto]);
    if (removed.error) logDbError("save: remove superseded photo", { message: removed.error.message });
  };

  if (isEmpty(next)) {
    if (existing) {
      const { error } = await db
        .from("technician_change_requests")
        .delete()
        .eq("id", existing.id)
        .eq("status", "pending");
      if (error) {
        logDbError("save: clear pending", error);
        return { ok: false, message: messages.generic };
      }
    }
    await removeObsolete();
    return { ok: true, created: false, cleared: true };
  }

  if (existing) {
    const { data: rows, error } = await db
      .from("technician_change_requests")
      .update(next)
      .eq("id", existing.id)
      .eq("status", "pending")
      .select("id");
    if (error || !rows || rows.length === 0) {
      logDbError("save: update pending", error);
      return { ok: false, message: error?.code === "42501" ? messages.forbidden : messages.generic };
    }
    await removeObsolete();
    return { ok: true, created: false, cleared: false };
  }

  const { error } = await db.from("technician_change_requests").insert({
    technician_id: current.id,
    requested_by: userId,
    ...next,
  });
  if (error?.code === "23505") {
    // A pending request appeared between the lookup and the insert (the
    // unique index caught it): merge into that one instead of failing.
    return saveProposal(db, userId, current, patch);
  }
  if (error) {
    logDbError("save: insert pending", error);
    return { ok: false, message: error.code === "42501" ? messages.forbidden : messages.generic };
  }
  await removeObsolete();
  return { ok: true, created: true, cleared: false };
}

export type SubmitOutcome = { status: "success" | "error"; message: string };

/**
 * Bio and phone together, as the form sends them. Values arrive already
 * validated and normalized by the schema; what equals the published record
 * simply drops out of the proposal.
 */
export async function submitOwnDescriptionPhone(
  db: Db,
  userId: string,
  input: { description: string | null; phone: string },
): Promise<SubmitOutcome> {
  const current = await ownRecord(db, userId);
  if (!current) return { status: "error", message: messages.notLinked };

  const outcome = await saveProposal(db, userId, current, {
    description_changed: true,
    new_description: input.description,
    phone_changed: true,
    new_phone: input.phone,
  });
  if (!outcome.ok) return { status: "error", message: outcome.message };
  if (outcome.cleared) return { status: "success", message: messages.nothingToChange };
  return { status: "success", message: outcome.created ? messages.submitted : messages.updated };
}

/** Withdraw the pending request entirely; the published record stays as it is. */
export async function cancelOwnChange(db: Db, userId: string): Promise<SubmitOutcome> {
  const current = await ownRecord(db, userId);
  if (!current) return { status: "error", message: messages.notLinked };
  const existing = await pendingRow(db, current.id);
  if (!existing) return { status: "error", message: messages.noPending };

  const { data: rows, error } = await db
    .from("technician_change_requests")
    .delete()
    .eq("id", existing.id)
    .eq("status", "pending")
    .select("id");
  if (error || !rows || rows.length === 0) {
    logDbError("cancel pending", error);
    return { status: "error", message: messages.generic };
  }
  if (
    existing.new_photo_path &&
    existing.new_photo_path !== current.photo_path &&
    isTechnicianPhotoPath(current.id, existing.new_photo_path)
  ) {
    const removed = await db.storage.from(TECHNICIAN_PHOTOS_BUCKET).remove([existing.new_photo_path]);
    if (removed.error) logDbError("cancel: remove proposed photo", { message: removed.error.message });
  }
  return { status: "success", message: messages.withdrawn };
}

// ---------------------------------------------------------------------------
// The proposed photo. Upload is the same three steps as the admin's (ticket,
// bytes straight to Storage, server verification); only the last step
// differs: the verified file becomes the pending proposal instead of being
// pointed at by the technician row.
// ---------------------------------------------------------------------------

const photoFailure = (message: string): TechnicianPhotoState => ({ status: "error", message, count: 0 });
const photoSuccess = (message: string): TechnicianPhotoState => ({ status: "success", message, count: 1 });

/**
 * Removes an uploaded file that nothing points at: neither the published
 * record nor a pending proposal. Never deletes when it cannot tell.
 */
async function discardUnsaved(db: Db, path: string): Promise<"removed" | "kept" | "leftover"> {
  const [published, proposed] = await Promise.all([
    db.from("technicians").select("id").eq("photo_path", path),
    db.from("technician_change_requests").select("id").eq("new_photo_path", path).eq("status", "pending"),
  ]);
  if (published.error || proposed.error) {
    logDbError("photo cleanup: cannot verify, file kept", published.error ?? proposed.error);
    return "leftover";
  }
  if ((published.data ?? []).length > 0 || (proposed.data ?? []).length > 0) return "kept";
  const removed = await db.storage.from(TECHNICIAN_PHOTOS_BUCKET).remove([path]);
  if (removed.error) {
    logDbError("photo cleanup: remove failed", { message: removed.error.message });
    return "leftover";
  }
  return "removed";
}

const pathInput = z.object({ path: z.string().max(200) });

export async function finalizeOwnPhotoProposal(
  db: Db,
  userId: string,
  input: unknown,
): Promise<TechnicianPhotoState> {
  const current = await ownRecord(db, userId);
  if (!current) return photoFailure(messages.notLinked);

  const parsed = pathInput.safeParse(input);
  if (!parsed.success || !isTechnicianPhotoPath(current.id, parsed.data.path)) {
    return photoFailure(technicianPhotoMessages.foreignPath);
  }
  const { path } = parsed.data;
  if (current.photo_path === path) return photoSuccess(technicianPhotoMessages.alreadySaved);

  const fail = async (message: string): Promise<TechnicianPhotoState> => {
    const outcome = await discardUnsaved(db, path);
    return outcome === "leftover"
      ? { status: "error", message, count: 0, leftover: true }
      : photoFailure(message);
  };

  const info = await db.storage.from(TECHNICIAN_PHOTOS_BUCKET).info(path);
  if (info.error || !info.data) {
    logDbError("photo finalize: info", { message: info.error?.message });
    return fail(imageMessages.uploadMissing);
  }
  if (typeof info.data.size === "number" && info.data.size > MAX_IMAGE_BYTES) {
    return fail(imageMessages.tooLarge);
  }
  const downloaded = await db.storage.from(TECHNICIAN_PHOTOS_BUCKET).download(path);
  if (downloaded.error || !downloaded.data) {
    logDbError("photo finalize: download", { message: downloaded.error?.message });
    return fail(imageMessages.uploadMissing);
  }
  const check = checkImageBytes(new Uint8Array(await downloaded.data.arrayBuffer()));
  if (!check.ok) return fail(check.message);
  if (!path.endsWith(`.${check.extension}`)) return fail(imageMessages.type);

  const outcome = await saveProposal(db, userId, current, {
    photo_change: "replace",
    new_photo_path: path,
  });
  if (!outcome.ok) return fail(outcome.message);
  return photoSuccess(messages.photoSubmitted);
}

/** The browser never got an answer: remove what may be left, keep anything in use. */
export async function abandonOwnPhotoProposal(
  db: Db,
  userId: string,
  input: unknown,
): Promise<TechnicianPhotoState> {
  const current = await ownRecord(db, userId);
  if (!current) return photoFailure(messages.notLinked);
  const parsed = pathInput.safeParse(input);
  if (!parsed.success || !isTechnicianPhotoPath(current.id, parsed.data.path)) {
    return photoFailure(technicianPhotoMessages.foreignPath);
  }
  const outcome = await discardUnsaved(db, parsed.data.path);
  if (outcome === "kept") return photoSuccess(technicianPhotoMessages.alreadySaved);
  if (outcome === "removed") return photoSuccess(imageMessages.uploadCancelled);
  return { status: "error", message: imageMessages.leftover, count: 0, leftover: true };
}

/** Ask to remove the published photo; it stays visible until the owner approves. */
export async function requestOwnPhotoRemoval(db: Db, userId: string): Promise<TechnicianPhotoState> {
  const current = await ownRecord(db, userId);
  if (!current) return photoFailure(messages.notLinked);
  if (!current.photo_path) {
    // Nothing published to remove. A pending replacement is simply withdrawn
    // from the proposal, keeping any bio/phone parts.
    const existing = await pendingRow(db, current.id);
    if (!existing || existing.photo_change !== "replace") return photoSuccess(messages.noPhoto);
  }
  const outcome = await saveProposal(db, userId, current, {
    photo_change: "remove",
    new_photo_path: null,
  });
  if (!outcome.ok) return photoFailure(outcome.message);
  return photoSuccess(
    current.photo_path ? messages.photoRemovalSubmitted : messages.withdrawn,
  );
}

// ---------------------------------------------------------------------------
// The owner's side: the notification list and the decision.
// ---------------------------------------------------------------------------

type TechnicianRow = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  phone: string;
  photo_path: string | null;
  is_published: boolean;
  is_active: boolean;
};

/**
 * Every pending proposal, oldest first, with the current values beside the
 * proposed ones and signed previews of both photos. RLS lets only the owner
 * read these rows; the action checks the permission before calling.
 */
export async function listPendingChanges(db: Db): Promise<PendingTechnicianChange[]> {
  const { data, error } = await db
    .from("technician_change_requests")
    .select(requestColumns)
    .eq("status", "pending")
    .order("created_at", { ascending: true });
  if (error) {
    logDbError("list pending", error);
    throw new Error("Could not load technician change requests");
  }
  const rows = (data ?? []) as RequestRow[];
  if (rows.length === 0) return [];

  const { data: technicians, error: techniciansError } = await db
    .from("technicians")
    .select("id, name, slug, description, phone, photo_path, is_published, is_active")
    .in("id", [...new Set(rows.map((row) => row.technician_id))]);
  if (techniciansError) {
    logDbError("list pending: technicians", techniciansError);
    throw new Error("Could not load technician change requests");
  }
  const byId = new Map(((technicians ?? []) as TechnicianRow[]).map((row) => [row.id, row]));

  const photoPaths = rows.flatMap((row) => {
    const technician = byId.get(row.technician_id);
    return [technician?.photo_path, row.new_photo_path].filter(
      (path): path is string => Boolean(path),
    );
  });
  const urls = await signImagePaths(db, photoPaths, TECHNICIAN_PHOTOS_BUCKET);

  return rows.flatMap((row) => {
    const technician = byId.get(row.technician_id);
    if (!technician) return [];
    return [
      {
        id: row.id,
        technicianId: technician.id,
        technicianName: technician.name,
        technicianSlug: technician.slug,
        isPublished: technician.is_published,
        isActive: technician.is_active,
        currentDescription: technician.description,
        descriptionChanged: row.description_changed,
        newDescription: row.new_description,
        currentPhone: technician.phone,
        phoneChanged: row.phone_changed,
        newPhone: row.new_phone,
        photoChange: row.photo_change,
        currentPhotoUrl: technician.photo_path
          ? (urls.get(technician.photo_path) ?? null)
          : null,
        newPhotoUrl: row.new_photo_path ? (urls.get(row.new_photo_path) ?? null) : null,
        createdAt: row.created_at,
      },
    ];
  });
}

/**
 * Approve or reject one request. The RPC checks the owner again, applies or
 * discards the proposal and marks it reviewed in one transaction, and
 * returns the photo file the decision made obsolete; removing that file is
 * best-effort here and reported when it fails.
 */
export async function reviewTechnicianChangeRecord(
  db: Db,
  requestId: string,
  decision: "approve" | "reject",
): Promise<ReviewState> {
  if (!uuid.safeParse(requestId).success) {
    return { status: "error", message: messages.alreadyReviewed };
  }
  const { data, error } = await db.rpc(
    decision === "approve" ? "approve_technician_change" : "reject_technician_change",
    { request_id: requestId },
  );
  if (error) {
    logDbError(`review: ${decision}`, error);
    if (error.code === "42501") return { status: "error", message: messages.forbidden };
    if (error.code === "P0002" || error.code === "23505") {
      return { status: "error", message: messages.alreadyReviewed };
    }
    return { status: "error", message: messages.generic };
  }

  const row = (Array.isArray(data) ? data[0] : data) as
    | { technician_id: string; obsolete_photo_path: string | null }
    | undefined;
  let cleanupFailed = false;
  if (row?.obsolete_photo_path) {
    if (isTechnicianPhotoPath(row.technician_id, row.obsolete_photo_path)) {
      const removed = await db.storage
        .from(TECHNICIAN_PHOTOS_BUCKET)
        .remove([row.obsolete_photo_path]);
      if (removed.error) {
        logDbError("review: remove obsolete photo", { message: removed.error.message });
        cleanupFailed = true;
      }
    } else {
      console.error("[technician-changes] review: refusing unsafe obsolete photo path", {
        technicianId: row.technician_id,
      });
      cleanupFailed = true;
    }
  }

  const base = decision === "approve" ? messages.approved : messages.rejected;
  return {
    status: "success",
    message: cleanupFailed ? `${base} ${messages.cleanupLeft}` : base,
  };
}
