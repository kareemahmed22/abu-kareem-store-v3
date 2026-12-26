import { z } from "zod";

import { productAvailabilities } from "@/features/products/types";

/** The form's own vocabulary. Everything here is a plain string, so it can be echoed back. */
export const productFields = [
  "name",
  "slug",
  "categoryId",
  "description",
  "price",
  "availability",
  "status",
] as const;

export type ProductField = (typeof productFields)[number];
export type ProductFormValues = Record<ProductField, string>;
export type ProductFieldErrors = Partial<Record<ProductField, string>>;

export const publicationStatuses = ["draft", "published"] as const;

/** Highest price accepted, in EGP. Far below the 32-bit limit of the `price` column (piasters). */
export const MAX_PRICE_EGP = 10_000_000;

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const MAX_SLUG_LENGTH = 120;

export const productMessages = {
  nameRequired: "اكتب اسم المنتج.",
  nameTooLong: "اسم المنتج لا يزيد عن 200 حرف.",
  slugInvalid: "الرابط يقبل حروفًا إنجليزية صغيرة وأرقامًا وشرطات فقط، مثل: hd-receiver-2.",
  slugTooLong: "الرابط لا يزيد عن 120 حرفًا.",
  categoryInvalid: "اختر قسمًا صالحًا.",
  descriptionTooLong: "الوصف لا يزيد عن 5000 حرف.",
  priceInvalid: "اكتب السعر بالجنيه كرقم، مثل 1250 أو 1250.50، أو اتركه فارغًا.",
  priceTooHigh: "السعر أعلى من الحد المسموح.",
  availabilityInvalid: "اختر حالة التوفر.",
  statusInvalid: "اختر حالة النشر.",
} as const;

const digitMap: Record<string, string> = {
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
};

export type PriceParse = { ok: true; piasters: number | null } | { ok: false; reason: "invalid" | "too-high" };

/**
 * Turns what a person typed (EGP, Western or Arabic-Indic digits, `.` `,` or `٫`
 * as the decimal mark) into integer piasters. Empty means "no price" (`null`),
 * never zero. Works on strings, so no floating point is involved.
 */
export function parsePriceToPiasters(input: string): PriceParse {
  let normalized = input
    .trim()
    .replace(/[٠-٩۰-۹]/g, (digit) => digitMap[digit] ?? digit)
    .replace(/٫/g, ".")
    .replace(/[٬\s]/g, "");
  // A comma is a thousands separator ("1,250") and nothing else: "12,5" is refused
  // instead of being read as 12.5 or 125.
  if (normalized.includes(",")) {
    if (!/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(normalized)) return { ok: false, reason: "invalid" };
    normalized = normalized.replaceAll(",", "");
  }
  if (normalized === "") return { ok: true, piasters: null };
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(normalized);
  if (!match) return { ok: false, reason: "invalid" };

  const piasters = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0") || 0);
  if (piasters > MAX_PRICE_EGP * 100) return { ok: false, reason: "too-high" };
  return { ok: true, piasters };
}

/** The editable text for a stored price. `null` stays empty and `0` stays `0`. */
export function piastersToInput(piasters: number | null): string {
  if (piasters === null) return "";
  const whole = Math.trunc(piasters / 100);
  const fraction = piasters % 100;
  return fraction === 0 ? String(whole) : `${whole}.${String(fraction).padStart(2, "0")}`;
}

/** Latin letters and digits only; a name with none (for example Arabic) gives "". */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

const text = (value: FormDataEntryValue | null | undefined) =>
  typeof value === "string" ? value : "";

export function readProductValues(
  source: FormData | Partial<Record<ProductField, unknown>>,
): ProductFormValues {
  const read = (field: ProductField) =>
    source instanceof FormData
      ? text(source.get(field))
      : typeof source[field] === "string"
        ? (source[field] as string)
        : "";
  return Object.fromEntries(productFields.map((field) => [field, read(field)])) as ProductFormValues;
}

export type ParsedProduct = {
  name: string;
  /** `null` = not typed: generate one (create) or keep the current one (edit). */
  slug: string | null;
  categoryId: string;
  description: string | null;
  priceInPiasters: number | null;
  availability: (typeof productAvailabilities)[number];
  isPublished: boolean;
};

export type ProductParse =
  | { ok: true; data: ParsedProduct; values: ProductFormValues }
  | { ok: false; fieldErrors: ProductFieldErrors; values: ProductFormValues };

export function parseProductForm(
  source: FormData | Partial<Record<ProductField, unknown>>,
): ProductParse {
  const values = readProductValues(source);
  const errors: ProductFieldErrors = {};

  const name = values.name.trim();
  if (!name) errors.name = productMessages.nameRequired;
  else if (name.length > 200) errors.name = productMessages.nameTooLong;

  const slugText = values.slug.trim().toLowerCase();
  if (slugText && slugText.length > MAX_SLUG_LENGTH) errors.slug = productMessages.slugTooLong;
  else if (slugText && !SLUG_PATTERN.test(slugText)) errors.slug = productMessages.slugInvalid;

  if (!z.uuid().safeParse(values.categoryId).success) errors.categoryId = productMessages.categoryInvalid;

  const description = values.description.trim();
  if (description.length > 5000) errors.description = productMessages.descriptionTooLong;

  const price = parsePriceToPiasters(values.price);
  if (!price.ok) {
    errors.price = price.reason === "too-high" ? productMessages.priceTooHigh : productMessages.priceInvalid;
  }

  const availability = z.enum(productAvailabilities).safeParse(values.availability);
  if (!availability.success) errors.availability = productMessages.availabilityInvalid;

  const status = z.enum(publicationStatuses).safeParse(values.status);
  if (!status.success) errors.status = productMessages.statusInvalid;

  if (Object.keys(errors).length > 0 || !price.ok || !availability.success || !status.success) {
    return { ok: false, fieldErrors: errors, values };
  }

  return {
    ok: true,
    values,
    data: {
      name,
      slug: slugText || null,
      categoryId: values.categoryId,
      description: description || null,
      priceInPiasters: price.piasters,
      availability: availability.data,
      isPublished: status.data === "published",
    },
  };
}
