import "server-only";

import { randomUUID } from "node:crypto";

import { z } from "zod";

import {
  buildImagePath,
  checkImageBytes,
  imageMessages,
  classifyImagePath,
  imageExtensions,
  isNewImagePath,
  allowedImageMimes,
  type ImageMime,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_PRODUCT,
  PRODUCT_IMAGES_BUCKET,
} from "@/features/products/image-rules";
import { notifyStockAlerts } from "@/features/stock-alerts/service";
import type { createClient } from "@/lib/supabase/server";

import { type ProductFieldErrors, type ProductFormValues, parseProductForm, productMessages, slugify } from "./schema";
import type { FormState, ImageState } from "./types";

type Db = Awaited<ReturnType<typeof createClient>>;
type DbError = { code?: string; message?: string } | null;

export const adminMessages = {
  fix: "راجع الحقول المحددة ثم حاول مرة أخرى.",
  generic: "تعذر إتمام العملية. حاول مرة أخرى بعد قليل.",
  forbidden: "ليست لديك صلاحية لهذه العملية.",
  notFound: "المنتج غير موجود، أو لا تملك صلاحية الوصول إليه.",
  slugTaken: "هذا الرابط مستخدم لمنتج آخر. اختر رابطًا مختلفًا.",
  saved: "تم حفظ التغييرات.",
  confirmDelete: "أكّد الحذف النهائي أولًا.",
  deletePublished: "لا يمكن حذف منتج منشور. ألغِ نشره أولًا (يصبح مسودة)، ثم احذفه.",
  deleteFilesFailed: "تعذر حذف ملفات صور المنتج، فلم يُحذف المنتج. حاول مرة أخرى.",
  imageUploaded: "تم رفع الصورة.",
  imageUploadFailed: "تعذر رفع الصورة. لم يُحفظ شيء، حاول مرة أخرى.",
  imageSaveFailed: "تعذر حفظ بيانات الصورة، فلم تُرفع. حاول مرة أخرى.",
  imageDeleted: "تم حذف الصورة.",
  imageDeleteFailed: "تعذر حذف الصورة. حاول مرة أخرى.",
  imageRowLeftAfterFile:
    "حُذف ملف الصورة لكن تعذر حذف سجلها، فما زالت تظهر في القائمة بلا ملف. اضغط حذف مرة أخرى لإكمال العملية.",
  imageNotFound: "الصورة غير موجودة.",
  imageUnsafePath: "مسار ملف هذه الصورة غير آمن، فلم يُحذف شيء. يلزم مراجعته من المطوّر.",
  imageAlreadySaved: "هذه الصورة محفوظة بالفعل.",
  imageForeignPath: "مسار الصورة غير صالح لهذا المنتج.",
  deleteProductFailed: "حُذفت ملفات صور المنتج لكن تعذر حذف المنتج نفسه. أعد المحاولة.",
  imageUpdated: "تم تحديث الصور.",
  imageUpdateFailed: "تعذر تحديث ترتيب الصور. حاول مرة أخرى.",
} as const;

/** Only the error class and message reach the log: never request data. */
function logDbError(scope: string, error: DbError) {
  console.error(`[admin-products] ${scope}`, { code: error?.code, message: error?.message });
}

const uuid = z.uuid();

function failure(values: ProductFormValues | undefined, fieldErrors: ProductFieldErrors, message: string): FormState {
  return { status: "error", message, fieldErrors, values };
}

function dbFailure(scope: string, error: DbError, values?: ProductFormValues): FormState {
  logDbError(scope, error);
  if (error?.code === "42501") return failure(values, {}, adminMessages.forbidden);
  if (error?.code === "23514") return failure(values, {}, adminMessages.fix);
  return failure(values, {}, adminMessages.generic);
}

async function activeCategoryState(db: Db, categoryId: string): Promise<"active" | "missing" | "error"> {
  const { data, error } = await db
    .from("categories")
    .select("id")
    .eq("id", categoryId)
    .eq("is_active", true)
    .maybeSingle();
  if (error) {
    logDbError("category lookup", error);
    return "error";
  }
  return data ? "active" : "missing";
}

function slugCandidates(name: string) {
  const base = slugify(name) || "product";
  const suffix = () => randomUUID().slice(0, 4);
  return [base, `${base}-${suffix()}`, `${base}-${suffix()}`, `${base}-${randomUUID().slice(0, 8)}`];
}

export type CreateResult = { ok: true; id: string } | { ok: false; state: FormState };

export async function createProductRecord(db: Db, source: FormData): Promise<CreateResult> {
  const parsed = parseProductForm(source);
  if (!parsed.ok) return { ok: false, state: failure(parsed.values, parsed.fieldErrors, adminMessages.fix) };
  const { data, values } = parsed;

  const category = await activeCategoryState(db, data.categoryId);
  if (category === "error") return { ok: false, state: failure(values, {}, adminMessages.generic) };
  if (category === "missing") {
    return {
      ok: false,
      state: failure(values, { categoryId: productMessages.categoryInvalid }, adminMessages.fix),
    };
  }

  // A typed slug is used as given; otherwise try generated ones until one is free.
  for (const slug of data.slug ? [data.slug] : slugCandidates(data.name)) {
    const { data: row, error } = await db
      .from("products")
      .insert({
        category_id: data.categoryId,
        name: data.name,
        slug,
        description: data.description,
        price: data.priceInPiasters,
        availability_status: data.availability,
        is_published: data.isPublished,
      })
      .select("id")
      .single();
    if (!error && row) return { ok: true, id: row.id };
    if (error?.code === "23505") {
      if (data.slug) return { ok: false, state: failure(values, { slug: adminMessages.slugTaken }, adminMessages.fix) };
      continue;
    }
    return { ok: false, state: dbFailure("create product", error, values) };
  }
  return { ok: false, state: failure(values, { slug: adminMessages.slugTaken }, adminMessages.fix) };
}

export async function updateProductRecord(db: Db, id: string, source: FormData): Promise<FormState> {
  if (!uuid.safeParse(id).success) return failure(undefined, {}, adminMessages.notFound);
  const parsed = parseProductForm(source);
  if (!parsed.ok) return failure(parsed.values, parsed.fieldErrors, adminMessages.fix);
  const { data, values } = parsed;

  const category = await activeCategoryState(db, data.categoryId);
  if (category === "error") return failure(values, {}, adminMessages.generic);
  if (category === "missing") {
    return failure(values, { categoryId: productMessages.categoryInvalid }, adminMessages.fix);
  }

  // Read the old availability first: a product coming back in stock emails
  // everyone who asked to be notified (best-effort, after the save succeeds).
  const { data: before } = await db
    .from("products")
    .select("availability_status")
    .eq("id", id)
    .maybeSingle();

  const { data: rows, error } = await db
    .from("products")
    .update({
      category_id: data.categoryId,
      name: data.name,
      // A blank slug keeps the current address: links to the product keep working.
      ...(data.slug ? { slug: data.slug } : {}),
      description: data.description,
      price: data.priceInPiasters,
      availability_status: data.availability,
      is_published: data.isPublished,
    })
    .eq("id", id)
    .select("id, name, slug");
  if (error?.code === "23505") return failure(values, { slug: adminMessages.slugTaken }, adminMessages.fix);
  if (error) return dbFailure("update product", error, values);
  if (!rows || rows.length === 0) return failure(values, {}, adminMessages.notFound);

  let message: string = adminMessages.saved;
  const cameBack =
    before?.availability_status === "out_of_stock" &&
    data.availability !== "out_of_stock" &&
    data.isPublished;
  if (cameBack) {
    try {
      const result = await notifyStockAlerts(db, rows[0]!);
      if (result.sent > 0) {
        message = `${adminMessages.saved} وبعّتنا إيميل تنبيه لـ${result.sent} عميل كان مستني المنتج.`;
      } else if (result.pending > 0 && !result.configured) {
        message = `${adminMessages.saved} فيه ${result.pending} عميل مستني تنبيه، بس خدمة الإيميل لسه مش مفعّلة.`;
      }
    } catch (notifyError) {
      console.error("[admin-products] stock alert notify", {
        message: notifyError instanceof Error ? notifyError.message : "unknown",
      });
    }
  }

  return { status: "success", message, values };
}

/** Permanent. Drafts only: a published product is hidden first, which is the safe "archive". */
export async function deleteProductRecord(db: Db, id: string, confirmed: boolean): Promise<FormState> {
  if (!confirmed) return failure(undefined, {}, adminMessages.confirmDelete);
  if (!uuid.safeParse(id).success) return failure(undefined, {}, adminMessages.notFound);

  const { data: product, error } = await db
    .from("products")
    .select("id, is_published")
    .eq("id", id)
    .maybeSingle();
  if (error) return dbFailure("delete: lookup", error);
  if (!product) return failure(undefined, {}, adminMessages.notFound);
  if (product.is_published) return failure(undefined, {}, adminMessages.deletePublished);

  // Files first: if this fails nothing is lost, and nothing is left behind if it works.
  const { data: images, error: imagesError } = await db
    .from("product_images")
    .select("storage_path")
    .eq("product_id", id);
  if (imagesError) return dbFailure("delete: images", imagesError);
  const rows = (images ?? []).map((image) => image.storage_path);

  // A path that cannot be placed safely in our bucket is never guessed at: refuse and say so.
  const unsafe = rows.filter((path) => classifyImagePath(id, path) === "unsafe");
  if (unsafe.length > 0) {
    console.error("[admin-products] delete: refusing unsafe image paths", { productId: id, count: unsafe.length });
    return failure(undefined, {}, adminMessages.imageUnsafePath);
  }

  // A legacy file that another product's row also points to stays: that row still needs it.
  const sharedResult = rows.length
    ? await db.from("product_images").select("storage_path").in("storage_path", rows).neq("product_id", id)
    : { data: [], error: null };
  if (sharedResult.error) return dbFailure("delete: shared paths", sharedResult.error);
  const shared = new Set((sharedResult.data ?? []).map((row) => row.storage_path));

  // Files in the product's folder that have no row (a half-finished upload) go too.
  const listed = await db.storage.from(PRODUCT_IMAGES_BUCKET).list(id, { limit: 1000 });
  if (listed.error) {
    logDbError("delete: storage list", { message: listed.error.message });
    return failure(undefined, {}, adminMessages.deleteFilesFailed);
  }
  const strays = (listed.data ?? [])
    .filter((entry) => entry.id !== null && SAFE_NAME.test(entry.name))
    .map((entry) => `${id}/${entry.name}`);

  const paths = [...new Set([...rows.filter((path) => !shared.has(path)), ...strays])];
  if (paths.length > 0) {
    const removed = await db.storage.from(PRODUCT_IMAGES_BUCKET).remove(paths);
    if (removed.error) {
      logDbError("delete: storage", { message: removed.error.message });
      return failure(undefined, {}, adminMessages.deleteFilesFailed);
    }
  }

  // The image rows go with the product (ON DELETE CASCADE).
  const { data: deleted, error: deleteError } = await db.from("products").delete().eq("id", id).select("id");
  if (deleteError || !deleted) {
    logDbError("delete: product", deleteError);
    // The files are gone, so rows that point at them would be wrong: drop those rows too.
    // The product (a draft) stays and deleting it again is safe.
    if (paths.length > 0) {
      const cleanup = await db.from("product_images").delete().eq("product_id", id);
      if (cleanup.error) logDbError("delete: dangling image rows", cleanup.error);
    }
    return failure(undefined, {}, adminMessages.deleteProductFailed);
  }
  if (deleted.length === 0) return failure(undefined, {}, adminMessages.notFound);
  return { status: "success" };
}

const SAFE_NAME = /^[A-Za-z0-9._-]+$/;

// ---------------------------------------------------------------------------
// Pictures
// ---------------------------------------------------------------------------
const imageFailure = (message: string, count: number): ImageState => ({ status: "error", message, count });
const imageSuccess = (message: string, count: number): ImageState => ({ status: "success", message, count: count + 1 });

type DiscardOutcome = "removed" | "kept" | "leftover";

/**
 * Removes a file that has no picture record. It never deletes a file some record uses, and
 * it never deletes when it cannot tell (the lookup failed). "leftover" means the file may
 * still be in Storage: the caller must say so. Only ids and the path reach the log.
 */
async function discardUnsaved(db: Db, productId: string, path: string): Promise<DiscardOutcome> {
  const { data: rows, error } = await db.from("product_images").select("id").eq("storage_path", path);
  if (error) {
    logDbError("upload cleanup: cannot verify, file kept", error);
    console.error("[admin-products] upload cleanup: retry abandon", { productId, path });
    return "leftover";
  }
  if ((rows ?? []).length > 0) return "kept";
  const removed = await db.storage.from(PRODUCT_IMAGES_BUCKET).remove([path]);
  if (removed.error) {
    logDbError("upload cleanup: remove failed", { message: removed.error.message });
    console.error("[admin-products] upload cleanup: retry abandon", { productId, path });
    return "leftover";
  }
  return "removed";
}

export type UploadTicket =
  | { ok: true; path: string; token: string }
  | { ok: false; message: string };

const ticketInput = z.object({
  mime: z.enum(allowedImageMimes as [ImageMime, ...ImageMime[]]),
  size: z.number().int().min(1).max(MAX_IMAGE_BYTES),
});

/**
 * Step 1 of a picture upload. Issues a one-file, one-path permission: the browser then
 * sends the bytes straight to Storage, so they never pass through a Server Action or a
 * Netlify Function (whose request limit is smaller than a 5 MiB picture). The path is
 * chosen here, from the product id and a fresh UUID, never by the caller. The type and
 * size given are only for early, friendly refusals: step 2 re-checks the stored bytes.
 */
export async function requestImageUploadRecord(db: Db, productId: string, input: unknown): Promise<UploadTicket> {
  if (!uuid.safeParse(productId).success) return { ok: false, message: adminMessages.notFound };
  const parsed = ticketInput.safeParse(input);
  if (!parsed.success) {
    const size = (input as { size?: unknown } | null)?.size;
    return { ok: false, message: typeof size === "number" && size > MAX_IMAGE_BYTES ? imageMessages.tooLarge : imageMessages.type };
  }

  const { data: product, error: productError } = await db.from("products").select("id").eq("id", productId).maybeSingle();
  if (productError) {
    logDbError("ticket: product", productError);
    return { ok: false, message: adminMessages.generic };
  }
  if (!product) return { ok: false, message: adminMessages.notFound };

  const { data: existing, error: existingError } = await db.from("product_images").select("id").eq("product_id", productId);
  if (existingError) {
    logDbError("ticket: existing images", existingError);
    return { ok: false, message: adminMessages.generic };
  }
  if ((existing ?? []).length >= MAX_IMAGES_PER_PRODUCT) return { ok: false, message: imageMessages.limit };

  const path = buildImagePath(productId, randomUUID(), imageExtensions[parsed.data.mime]);
  // `upsert` stays off: a ticket can create this one file, never replace an existing one.
  const signed = await db.storage.from(PRODUCT_IMAGES_BUCKET).createSignedUploadUrl(path);
  if (signed.error || !signed.data?.token) {
    logDbError("ticket: sign", { message: signed.error?.message });
    return { ok: false, message: adminMessages.imageUploadFailed };
  }
  return { ok: true, path, token: signed.data.token };
}

const pathInput = z.object({ path: z.string().max(200) });

/**
 * Step 3: the browser says it is done. Nothing it says is trusted: the file is looked up,
 * its real size and first bytes are checked, and only then is the row written.
 *
 * Who cleans up: once the path is one this app issued for this product, THIS function owns
 * the file. Every failure after that point goes through `fail`, which removes the file
 * (unless a record already uses it) and sets `leftover` when it could not. The browser
 * calls `abandon` only when it never got an answer, or when `leftover` is set.
 */
export async function finalizeImageUploadRecord(
  db: Db,
  productId: string,
  input: unknown,
  count = 0,
): Promise<ImageState> {
  const parsed = pathInput.safeParse(input);
  // Only a path this app could have issued for this product is ever touched.
  if (!uuid.safeParse(productId).success || !parsed.success || !isNewImagePath(productId, parsed.data.path)) {
    return imageFailure(adminMessages.imageForeignPath, count);
  }
  const { path } = parsed.data;

  const fail = async (message: string): Promise<ImageState> => {
    const outcome = await discardUnsaved(db, productId, path);
    return outcome === "leftover"
      ? { status: "error", message, count, leftover: true }
      : imageFailure(message, count);
  };

  const rawAlt = (input as { alt?: unknown }).alt;
  if (rawAlt !== undefined && typeof rawAlt !== "string") return fail(adminMessages.fix);
  const alt = (rawAlt ?? "").trim();
  if (alt.length > 300) return fail(imageMessages.altTooLong);

  const { data: product, error: productError } = await db
    .from("products")
    .select("id, name")
    .eq("id", productId)
    .maybeSingle();
  if (productError) {
    logDbError("finalize: product", productError);
    return fail(adminMessages.generic);
  }
  if (!product) return fail(adminMessages.notFound);

  // A file that already has a record is in use: never touch it.
  const { data: taken, error: takenError } = await db.from("product_images").select("id").eq("storage_path", path);
  if (takenError) {
    logDbError("finalize: existing record", takenError);
    return fail(adminMessages.generic);
  }
  if ((taken ?? []).length > 0) return imageFailure(adminMessages.imageAlreadySaved, count);

  const { data: existing, error: existingError } = await db
    .from("product_images")
    .select("display_order")
    .eq("product_id", productId);
  if (existingError) {
    logDbError("finalize: existing images", existingError);
    return fail(adminMessages.generic);
  }
  if ((existing ?? []).length >= MAX_IMAGES_PER_PRODUCT) return fail(imageMessages.limit);

  // Does the file exist, and is it small enough to be worth reading?
  const info = await db.storage.from(PRODUCT_IMAGES_BUCKET).info(path);
  if (info.error || !info.data) {
    logDbError("finalize: info", { message: info.error?.message });
    return fail(imageMessages.uploadMissing);
  }
  if (typeof info.data.size === "number" && info.data.size > MAX_IMAGE_BYTES) return fail(imageMessages.tooLarge);

  const downloaded = await db.storage.from(PRODUCT_IMAGES_BUCKET).download(path);
  if (downloaded.error || !downloaded.data) {
    logDbError("finalize: download", { message: downloaded.error?.message });
    return fail(imageMessages.uploadMissing);
  }
  const bytes = new Uint8Array(await downloaded.data.arrayBuffer());
  const check = checkImageBytes(bytes);
  if (!check.ok) return fail(check.message);
  // The name promises one type; the content must agree.
  if (!path.endsWith(`.${check.extension}`)) return fail(imageMessages.type);

  const order = (existing ?? []).reduce((max, row) => Math.max(max, row.display_order + 1), 0);
  const { error: insertError } = await db.from("product_images").insert({
    product_id: productId,
    storage_path: path,
    alt_text: alt || product.name,
    display_order: order,
  });
  if (insertError) {
    logDbError("finalize: image row", insertError);
    return fail(adminMessages.imageSaveFailed);
  }
  return imageSuccess(adminMessages.imageUploaded, count);
}

/**
 * The browser never got an answer (cancelled, network failure), or was told `leftover`:
 * remove what may be left. A file with a record is a saved picture, so it is kept and the
 * call still succeeds: the file is not an orphan.
 */
export async function abandonImageUploadRecord(db: Db, productId: string, input: unknown, count = 0): Promise<ImageState> {
  const parsed = pathInput.safeParse(input);
  if (!uuid.safeParse(productId).success || !parsed.success || !isNewImagePath(productId, parsed.data.path)) {
    return imageFailure(adminMessages.imageForeignPath, count);
  }
  const outcome = await discardUnsaved(db, productId, parsed.data.path);
  if (outcome === "kept") return { status: "success", message: adminMessages.imageAlreadySaved, count };
  if (outcome === "removed") return { status: "success", message: imageMessages.uploadCancelled, count };
  return { status: "error", message: imageMessages.leftover, count, leftover: true };
}

export const imageIntents = ["delete", "primary", "up", "down", "alt"] as const;
type ImageIntent = (typeof imageIntents)[number];

type ImageRow = { id: string; storage_path: string; alt_text: string; display_order: number };

/** Writes display_order 0..n-1 in the given order; only rows whose position changed are touched. */
async function applyOrder(db: Db, ordered: readonly ImageRow[]) {
  for (const [index, image] of ordered.entries()) {
    if (image.display_order === index) continue;
    const { error } = await db.from("product_images").update({ display_order: index }).eq("id", image.id);
    if (error) {
      logDbError("reorder", error);
      return false;
    }
  }
  return true;
}

export async function manageProductImageRecord(
  db: Db,
  productId: string,
  source: FormData,
  count = 0,
): Promise<ImageState> {
  const intent = source.get("intent");
  const imageId = source.get("imageId");
  if (
    !uuid.safeParse(productId).success ||
    typeof imageId !== "string" ||
    !uuid.safeParse(imageId).success ||
    typeof intent !== "string" ||
    !(imageIntents as readonly string[]).includes(intent)
  ) {
    return imageFailure(adminMessages.imageNotFound, count);
  }

  const { data, error } = await db
    .from("product_images")
    .select("id, storage_path, alt_text, display_order")
    .eq("product_id", productId)
    .order("display_order")
    .order("created_at");
  if (error) {
    logDbError("images: list", error);
    return imageFailure(adminMessages.generic, count);
  }
  const images: ImageRow[] = data ?? [];
  const index = images.findIndex((image) => image.id === imageId);
  const target = images[index];
  if (!target) return imageFailure(adminMessages.imageNotFound, count);

  switch (intent as ImageIntent) {
    case "delete": {
      // File first, then the row. If the row delete fails the row stays, pointing at a
      // missing file, and deleting again works (removing a missing file is not an error).
      const kind = classifyImagePath(productId, target.storage_path);
      if (kind === "unsafe") {
        console.error("[admin-products] image delete: refusing unsafe path", { productId, imageId: target.id });
        return imageFailure(adminMessages.imageUnsafePath, count);
      }
      // The same file may be used by another row (a legacy path): then only this row goes.
      const { data: others, error: othersError } = await db
        .from("product_images")
        .select("id")
        .eq("storage_path", target.storage_path)
        .neq("id", target.id);
      if (othersError) {
        logDbError("images: shared path", othersError);
        return imageFailure(adminMessages.imageDeleteFailed, count);
      }
      let fileRemoved = false;
      if ((others ?? []).length === 0) {
        const removed = await db.storage.from(PRODUCT_IMAGES_BUCKET).remove([target.storage_path]);
        if (removed.error) {
          logDbError("images: storage remove", { message: removed.error.message });
          return imageFailure(adminMessages.imageDeleteFailed, count);
        }
        fileRemoved = true;
      }
      const deleteRow = () => db.from("product_images").delete().eq("id", target.id).eq("product_id", productId);
      let { error: deleteError } = await deleteRow();
      if (deleteError) {
        logDbError("images: delete row (retrying once)", deleteError);
        ({ error: deleteError } = await deleteRow());
      }
      if (deleteError) {
        logDbError("images: delete row", deleteError);
        if (!fileRemoved) return imageFailure(adminMessages.imageDeleteFailed, count);
        // The file is gone but its row is not: say so, and keep what a retry needs in the log.
        console.error("[admin-products] image delete: file removed, row kept", {
          productId,
          imageId: target.id,
          path: target.storage_path,
        });
        return imageFailure(adminMessages.imageRowLeftAfterFile, count);
      }
      return imageSuccess(adminMessages.imageDeleted, count);
    }
    case "primary": {
      const ordered = [target, ...images.filter((image) => image.id !== target.id)];
      return (await applyOrder(db, ordered))
        ? imageSuccess(adminMessages.imageUpdated, count)
        : imageFailure(adminMessages.imageUpdateFailed, count);
    }
    case "up":
    case "down": {
      const swapWith = intent === "up" ? index - 1 : index + 1;
      if (swapWith < 0 || swapWith >= images.length) return imageSuccess(adminMessages.imageUpdated, count);
      const ordered = [...images];
      [ordered[index], ordered[swapWith]] = [ordered[swapWith] as ImageRow, ordered[index] as ImageRow];
      return (await applyOrder(db, ordered))
        ? imageSuccess(adminMessages.imageUpdated, count)
        : imageFailure(adminMessages.imageUpdateFailed, count);
    }
    case "alt": {
      const raw = source.get("alt");
      const alt = typeof raw === "string" ? raw.trim() : "";
      if (!alt) return imageFailure(imageMessages.altRequired, count);
      if (alt.length > 300) return imageFailure(imageMessages.altTooLong, count);
      const { error: altError } = await db
        .from("product_images")
        .update({ alt_text: alt })
        .eq("id", target.id)
        .eq("product_id", productId);
      if (altError) {
        logDbError("images: alt", altError);
        return imageFailure(adminMessages.imageUpdateFailed, count);
      }
      return imageSuccess(adminMessages.imageUpdated, count);
    }
  }
}
