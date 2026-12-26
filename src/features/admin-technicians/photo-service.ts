import "server-only";

import { randomUUID } from "node:crypto";

import { z } from "zod";

import {
  checkImageBytes,
  imageExtensions,
  imageMessages,
  allowedImageMimes,
  type ImageMime,
  MAX_IMAGE_BYTES,
} from "@/features/products/image-rules";
import {
  buildTechnicianPhotoPath,
  isTechnicianPhotoPath,
  TECHNICIAN_PHOTOS_BUCKET,
} from "@/features/technicians/photo-rules";
import type { createClient } from "@/lib/supabase/server";

import { technicianAdminMessages } from "./service";
import type { TechnicianPhotoState } from "./types";

type Db = Awaited<ReturnType<typeof createClient>>;

export const technicianPhotoMessages = {
  uploaded: "تم رفع صورة الفني.",
  replaced: "تم تغيير صورة الفني.",
  deleted: "تم حذف صورة الفني.",
  deleteFailed: "تعذر حذف الصورة. حاول مرة أخرى.",
  noPhoto: "مفيش صورة محفوظة للفني ده.",
  uploadFailed: "تعذر رفع الصورة. لم يُحفظ شيء، حاول مرة أخرى.",
  saveFailed: "تعذر حفظ الصورة، فلم تُرفع. حاول مرة أخرى.",
  foreignPath: "مسار الصورة غير صالح لهذا الفني.",
  alreadySaved: "هذه الصورة محفوظة بالفعل.",
  oldLeft: "اتحفظت الصورة الجديدة، لكن تعذر حذف القديمة من التخزين.",
} as const;

const messages = technicianPhotoMessages;
const uuid = z.uuid();

function logError(scope: string, error: { code?: string; message?: string } | null) {
  console.error(`[admin-technicians] ${scope}`, { code: error?.code, message: error?.message });
}

const failure = (message: string): TechnicianPhotoState => ({ status: "error", message, count: 0 });
const success = (message: string): TechnicianPhotoState => ({ status: "success", message, count: 1 });

async function lookup(db: Db, id: string) {
  return db.from("technicians").select("id, photo_path").eq("id", id).maybeSingle();
}

/**
 * Removes an uploaded file that no technician row points at. Never deletes a file
 * in use, and never deletes when it cannot tell. "leftover" = it may still exist.
 */
async function discardUnsaved(db: Db, path: string): Promise<"removed" | "kept" | "leftover"> {
  const { data: rows, error } = await db.from("technicians").select("id").eq("photo_path", path);
  if (error) {
    logError("photo cleanup: cannot verify, file kept", error);
    return "leftover";
  }
  if ((rows ?? []).length > 0) return "kept";
  const removed = await db.storage.from(TECHNICIAN_PHOTOS_BUCKET).remove([path]);
  if (removed.error) {
    logError("photo cleanup: remove failed", { message: removed.error.message });
    return "leftover";
  }
  return "removed";
}

export type TechnicianPhotoTicket = { ok: true; path: string; token: string } | { ok: false; message: string };

const ticketInput = z.object({
  mime: z.enum(allowedImageMimes as [ImageMime, ...ImageMime[]]),
  size: z.number().int().min(1).max(MAX_IMAGE_BYTES),
});

/**
 * Step 1 of the upload (same three steps as product images): a one-file, one-path
 * permission. The path is chosen here from the technician id and a fresh UUID,
 * never by the caller. Type and size are only early refusals; finalize re-checks
 * the stored bytes.
 */
export async function requestTechnicianPhotoUploadRecord(
  db: Db,
  technicianId: string,
  input: unknown,
): Promise<TechnicianPhotoTicket> {
  if (!uuid.safeParse(technicianId).success) return { ok: false, message: technicianAdminMessages.notFound };
  const parsed = ticketInput.safeParse(input);
  if (!parsed.success) {
    const size = (input as { size?: unknown } | null)?.size;
    return {
      ok: false,
      message: typeof size === "number" && size > MAX_IMAGE_BYTES ? imageMessages.tooLarge : imageMessages.type,
    };
  }

  const { data: technician, error } = await lookup(db, technicianId);
  if (error) {
    logError("photo ticket: technician", error);
    return { ok: false, message: technicianAdminMessages.generic };
  }
  if (!technician) return { ok: false, message: technicianAdminMessages.notFound };

  const path = buildTechnicianPhotoPath(technicianId, randomUUID(), imageExtensions[parsed.data.mime]);
  const signed = await db.storage.from(TECHNICIAN_PHOTOS_BUCKET).createSignedUploadUrl(path);
  if (signed.error || !signed.data?.token) {
    logError("photo ticket: sign", { message: signed.error?.message });
    return { ok: false, message: messages.uploadFailed };
  }
  return { ok: true, path, token: signed.data.token };
}

const pathInput = z.object({ path: z.string().max(200) });

/**
 * Step 3: the browser says it is done. Nothing it says is trusted: the stored
 * file's real size and first bytes are checked, then `photo_path` is pointed at
 * it and the previous file (if any) is removed. Every failure after the path is
 * proven ours cleans the new file up, setting `leftover` when it could not.
 */
export async function finalizeTechnicianPhotoUploadRecord(
  db: Db,
  technicianId: string,
  input: unknown,
): Promise<TechnicianPhotoState> {
  const parsed = pathInput.safeParse(input);
  if (!uuid.safeParse(technicianId).success || !parsed.success || !isTechnicianPhotoPath(technicianId, parsed.data.path)) {
    return failure(messages.foreignPath);
  }
  const { path } = parsed.data;

  const fail = async (message: string): Promise<TechnicianPhotoState> => {
    const outcome = await discardUnsaved(db, path);
    return outcome === "leftover" ? { status: "error", message, count: 0, leftover: true } : failure(message);
  };

  const { data: technician, error } = await lookup(db, technicianId);
  if (error) {
    logError("photo finalize: technician", error);
    return fail(technicianAdminMessages.generic);
  }
  if (!technician) return fail(technicianAdminMessages.notFound);
  if (technician.photo_path === path) return success(messages.alreadySaved);

  const info = await db.storage.from(TECHNICIAN_PHOTOS_BUCKET).info(path);
  if (info.error || !info.data) {
    logError("photo finalize: info", { message: info.error?.message });
    return fail(imageMessages.uploadMissing);
  }
  if (typeof info.data.size === "number" && info.data.size > MAX_IMAGE_BYTES) return fail(imageMessages.tooLarge);

  const downloaded = await db.storage.from(TECHNICIAN_PHOTOS_BUCKET).download(path);
  if (downloaded.error || !downloaded.data) {
    logError("photo finalize: download", { message: downloaded.error?.message });
    return fail(imageMessages.uploadMissing);
  }
  const check = checkImageBytes(new Uint8Array(await downloaded.data.arrayBuffer()));
  if (!check.ok) return fail(check.message);
  if (!path.endsWith(`.${check.extension}`)) return fail(imageMessages.type);

  const previousPath = technician.photo_path;
  const { data: rows, error: updateError } = await db
    .from("technicians")
    .update({ photo_path: path })
    .eq("id", technicianId)
    .select("id");
  if (updateError || !rows || rows.length === 0) {
    logError("photo finalize: update", updateError);
    return fail(messages.saveFailed);
  }

  if (previousPath && previousPath !== path) {
    const removed = await db.storage.from(TECHNICIAN_PHOTOS_BUCKET).remove([previousPath]);
    if (removed.error) {
      logError("photo finalize: remove previous", { message: removed.error.message });
      return success(`${messages.replaced} ${messages.oldLeft}`);
    }
    return success(messages.replaced);
  }
  return success(messages.uploaded);
}

/** The browser never got an answer: remove what may be left, keep a saved photo. */
export async function abandonTechnicianPhotoUploadRecord(
  db: Db,
  technicianId: string,
  input: unknown,
): Promise<TechnicianPhotoState> {
  const parsed = pathInput.safeParse(input);
  if (!uuid.safeParse(technicianId).success || !parsed.success || !isTechnicianPhotoPath(technicianId, parsed.data.path)) {
    return failure(messages.foreignPath);
  }
  const outcome = await discardUnsaved(db, parsed.data.path);
  if (outcome === "kept") return success(messages.alreadySaved);
  if (outcome === "removed") return success(imageMessages.uploadCancelled);
  return { status: "error", message: imageMessages.leftover, count: 0, leftover: true };
}

/** Removes the photo: file first, then the column, so a retry always works. */
export async function deleteTechnicianPhotoRecord(db: Db, technicianId: string): Promise<TechnicianPhotoState> {
  if (!uuid.safeParse(technicianId).success) return failure(technicianAdminMessages.notFound);

  const { data: technician, error } = await lookup(db, technicianId);
  if (error) {
    logError("photo delete: technician", error);
    return failure(technicianAdminMessages.generic);
  }
  if (!technician) return failure(technicianAdminMessages.notFound);
  if (!technician.photo_path) return success(messages.noPhoto);
  if (!isTechnicianPhotoPath(technicianId, technician.photo_path)) {
    console.error("[admin-technicians] photo delete: refusing unsafe path", { technicianId });
    return failure(messages.foreignPath);
  }

  const removed = await db.storage.from(TECHNICIAN_PHOTOS_BUCKET).remove([technician.photo_path]);
  if (removed.error) {
    logError("photo delete: storage remove", { message: removed.error.message });
    return failure(messages.deleteFailed);
  }
  const { data: rows, error: updateError } = await db
    .from("technicians")
    .update({ photo_path: null })
    .eq("id", technicianId)
    .select("id");
  if (updateError || !rows || rows.length === 0) {
    logError("photo delete: clear column", updateError);
    return failure(messages.deleteFailed);
  }
  return success(messages.deleted);
}
