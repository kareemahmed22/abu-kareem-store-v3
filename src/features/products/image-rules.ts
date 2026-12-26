/** Rules for product pictures. Pure, so the server and the tests share them. */

export const PRODUCT_IMAGES_BUCKET = "product-images";

/** Keep in step with `file_size_limit` in the Storage migration. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES_PER_PRODUCT = 10;
export const SIGNED_URL_SECONDS = 60 * 60;

export const imageExtensions = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
export type ImageMime = keyof typeof imageExtensions;
export const allowedImageMimes = Object.keys(imageExtensions) as ImageMime[];

export const imageMessages = {
  missing: "اختر صورة أولًا.",
  empty: "الملف فارغ.",
  tooLarge: "حجم الصورة أكبر من 5 ميجابايت.",
  type: "نوع الملف غير مسموح. الأنواع المسموحة: JPG وPNG وWebP.",
  uploadMissing: "لم يكتمل رفع الملف. حاول مرة أخرى.",
  uploadCancelled: "أُلغي الرفع. لم يُحفظ شيء.",
  uploadNetwork: "تعذر رفع الملف. تأكد من الاتصال وحاول مرة أخرى.",
  limit: "وصلت إلى الحد الأقصى لعدد الصور (10). احذف صورة قبل إضافة أخرى.",
  altRequired: "اكتب وصفًا للصورة.",
  leftover:
    "وتعذر حذف الملف المرفوع تلقائيًا، فقد يبقى في التخزين دون صورة محفوظة. أعد المحاولة، وإن تكرر ذلك فأبلغ المطوّر.",
  altTooLong: "وصف الصورة لا يزيد عن 300 حرف.",
} as const;

/** Looks at the first bytes, not at the file name or the type the browser claims. */
export function sniffImageType(bytes: Uint8Array): ImageMime | null {
  const at = (index: number) => bytes[index];
  if (bytes.length >= 3 && at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => at(index) === byte)
  ) {
    return "image/png";
  }
  const ascii = (from: number, to: number) => String.fromCharCode(...Array.from(bytes.slice(from, to)));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

export type ImageCheck =
  | { ok: true; mime: ImageMime; extension: (typeof imageExtensions)[ImageMime] }
  | { ok: false; message: string };

export function checkImageBytes(bytes: Uint8Array): ImageCheck {
  if (bytes.length === 0) return { ok: false, message: imageMessages.empty };
  if (bytes.length > MAX_IMAGE_BYTES) return { ok: false, message: imageMessages.tooLarge };
  const mime = sniffImageType(bytes);
  if (!mime) return { ok: false, message: imageMessages.type };
  return { ok: true, mime, extension: imageExtensions[mime] };
}

/** `<product id>/<new uuid>.<ext>`: always inside the product's own folder. */
export const buildImagePath = (productId: string, fileId: string, extension: string) =>
  `${productId}/${fileId}.${extension}`;

const UUID_PATTERN = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const extensionPattern = Object.values(imageExtensions).join("|");

/** Exactly what an upload ticket creates: `<product id>/<uuid>.<jpg|png|webp>`. */
export const isNewImagePath = (productId: string, path: string) =>
  new RegExp(`^${productId}/${UUID_PATTERN}\\.(${extensionPattern})$`).test(path);

const SAFE_SEGMENT = /^[A-Za-z0-9._-]+$/;
const FIRST_SEGMENT_IS_UUID = new RegExp(`^${UUID_PATTERN}$`);

/**
 * How a stored `storage_path` may be treated when its file is deleted.
 *  - `own`: inside the product's own folder (every upload since Phase 04C).
 *  - `legacy`: a plain relative path from Phase 04A (no product folder). 04A created no
 *    bucket, and the only bucket the app uses is `product-images`, so such a path is
 *    read relative to it.
 *  - `unsafe`: anything else (absolute, `..`, backslashes, URLs, empty segments, odd
 *    characters, or another product's folder). Never deleted: the caller refuses and logs.
 */
export type ImagePathKind = "own" | "legacy" | "unsafe";

export function classifyImagePath(productId: string, path: string): ImagePathKind {
  if (typeof path !== "string" || path.length === 0 || path.length > 500) return "unsafe";
  const segments = path.split("/");
  if (segments.some((segment) => !SAFE_SEGMENT.test(segment) || segment === "." || segment === "..")) {
    return "unsafe";
  }
  if (segments[0] === productId) return segments.length > 1 ? "own" : "unsafe";
  // A UUID-named top folder that is not this product's belongs to another product.
  return FIRST_SEGMENT_IS_UUID.test(segments[0] as string) ? "unsafe" : "legacy";
}
