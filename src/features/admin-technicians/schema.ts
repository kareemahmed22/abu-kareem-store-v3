import { z } from "zod";

import { slugify } from "@/features/admin-products/schema";
import { normalizeEgyptianMobile } from "@/features/technicians/contact";

export { slugify };

export const technicianFields = [
  "name",
  "slug",
  "email",
  "phone",
  "whatsapp",
  "description",
  "specialties",
  "serviceAreas",
  "sortOrder",
  "status",
  "active",
] as const;

export type TechnicianField = (typeof technicianFields)[number];
export type TechnicianFormValues = Record<TechnicianField, string>;
export type TechnicianFieldErrors = Partial<Record<TechnicianField, string>>;

export const publicationStatuses = ["draft", "published"] as const;
export const activityStatuses = ["active", "inactive"] as const;

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const MAX_SLUG_LENGTH = 80;
export const MAX_NAME_LENGTH = 100;
export const MAX_DESCRIPTION_LENGTH = 1000;
export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 60;
export const MAX_SORT_ORDER = 9999;

export const technicianMessages = {
  nameRequired: "اكتب اسم الفني.",
  nameTooLong: "اسم الفني لا يزيد عن 100 حرف.",
  slugInvalid: "الرابط يقبل حروفًا إنجليزية صغيرة وأرقامًا وشرطات فقط، مثل: ahmed-ali.",
  slugTooLong: "الرابط لا يزيد عن 80 حرفًا.",
  emailInvalid: "اكتب بريدًا إلكترونيًا صحيحًا، أو اتركه فارغًا.",
  phoneRequired: "اكتب رقم هاتف الفني.",
  phoneInvalid: "اكتب رقم موبايل مصريًا صحيحًا، مثل 01012345678.",
  whatsappInvalid: "رقم واتساب غير صالح. اكتب رقم موبايل مصريًا مثل 01012345678، أو اتركه فارغًا.",
  descriptionTooLong: "الوصف لا يزيد عن 1000 حرف.",
  specialtiesRequired: "اكتب تخصصًا واحدًا على الأقل.",
  specialtiesTooMany: "الحد الأقصى 10 تخصصات.",
  serviceAreasRequired: "اكتب منطقة خدمة واحدة على الأقل.",
  serviceAreasTooMany: "الحد الأقصى 10 مناطق.",
  tagTooLong: "كل عنصر لا يزيد عن 60 حرفًا.",
  sortOrderInvalid: "اكتب ترتيب العرض كرقم صحيح من 0 إلى 9999.",
  statusInvalid: "اختر حالة النشر.",
  activeInvalid: "اختر حالة التفعيل.",
} as const;

/** Newline, comma (Latin or Arabic) and semicolon all separate items. */
const TAG_SEPARATOR = /[\n\r,،;؛]+/;
const CONTROL = /[\u0000-\u001f\u007f]/g;

export type TagParse = { ok: true; items: string[] } | { ok: false; reason: "empty" | "too-many" | "too-long" };

/** Splits, trims, collapses inner spaces, drops empties and exact duplicates. */
export function parseTags(input: string): TagParse {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const raw of input.split(TAG_SEPARATOR)) {
    const item = raw.replace(CONTROL, " ").replace(/\s+/g, " ").trim();
    if (!item || seen.has(item)) continue;
    if (Array.from(item).length > MAX_TAG_LENGTH) return { ok: false, reason: "too-long" };
    seen.add(item);
    items.push(item);
  }
  if (items.length === 0) return { ok: false, reason: "empty" };
  if (items.length > MAX_TAGS) return { ok: false, reason: "too-many" };
  return { ok: true, items };
}

export const tagsToInput = (items: readonly string[]) => items.join("\n");

const text = (value: FormDataEntryValue | null | undefined) => (typeof value === "string" ? value : "");

export function readTechnicianValues(
  source: FormData | Partial<Record<TechnicianField, unknown>>,
): TechnicianFormValues {
  const read = (field: TechnicianField) =>
    source instanceof FormData
      ? text(source.get(field))
      : typeof source[field] === "string"
        ? (source[field] as string)
        : "";
  return Object.fromEntries(technicianFields.map((field) => [field, read(field)])) as TechnicianFormValues;
}

export type ParsedTechnician = {
  name: string;
  /** `null` = not typed: generate one (create) or keep the current one (edit). */
  slug: string | null;
  /** The technician's account email, normalised; `null` = no account link. */
  email: string | null;
  phone: string;
  whatsapp: string | null;
  description: string | null;
  specialties: string[];
  serviceAreas: string[];
  sortOrder: number;
  isPublished: boolean;
  isActive: boolean;
};

export type TechnicianParse =
  | { ok: true; data: ParsedTechnician; values: TechnicianFormValues }
  | { ok: false; fieldErrors: TechnicianFieldErrors; values: TechnicianFormValues };

export function parseTechnicianForm(
  source: FormData | Partial<Record<TechnicianField, unknown>>,
): TechnicianParse {
  const values = readTechnicianValues(source);
  const errors: TechnicianFieldErrors = {};
  const m = technicianMessages;

  const name = values.name.trim().replace(/\s+/g, " ");
  if (!name) errors.name = m.nameRequired;
  else if (Array.from(name).length > MAX_NAME_LENGTH) errors.name = m.nameTooLong;

  const slugText = values.slug.trim().toLowerCase();
  if (slugText && slugText.length > MAX_SLUG_LENGTH) errors.slug = m.slugTooLong;
  else if (slugText && !SLUG_PATTERN.test(slugText)) errors.slug = m.slugInvalid;

  const emailText = values.email.trim().toLowerCase();
  let email: string | null = null;
  if (emailText) {
    if (z.email().safeParse(emailText).success && emailText.length <= 254) email = emailText;
    else errors.email = m.emailInvalid;
  }

  let phone = "";
  if (!values.phone.trim()) errors.phone = m.phoneRequired;
  else {
    const normalized = normalizeEgyptianMobile(values.phone);
    if (normalized) phone = normalized;
    else errors.phone = m.phoneInvalid;
  }

  let whatsapp: string | null = null;
  if (values.whatsapp.trim()) {
    whatsapp = normalizeEgyptianMobile(values.whatsapp);
    if (!whatsapp) errors.whatsapp = m.whatsappInvalid;
  }

  const description = values.description.trim();
  if (Array.from(description).length > MAX_DESCRIPTION_LENGTH) errors.description = m.descriptionTooLong;

  const specialties = parseTags(values.specialties);
  if (!specialties.ok) {
    errors.specialties =
      specialties.reason === "empty" ? m.specialtiesRequired : specialties.reason === "too-many" ? m.specialtiesTooMany : m.tagTooLong;
  }
  const areas = parseTags(values.serviceAreas);
  if (!areas.ok) {
    errors.serviceAreas =
      areas.reason === "empty" ? m.serviceAreasRequired : areas.reason === "too-many" ? m.serviceAreasTooMany : m.tagTooLong;
  }

  const sortText = values.sortOrder.trim() || "0";
  const sortOrder = /^\d{1,4}$/.test(sortText) ? Number(sortText) : NaN;
  if (!(sortOrder >= 0 && sortOrder <= MAX_SORT_ORDER)) errors.sortOrder = m.sortOrderInvalid;

  const status = z.enum(publicationStatuses).safeParse(values.status);
  if (!status.success) errors.status = m.statusInvalid;
  const activity = z.enum(activityStatuses).safeParse(values.active);
  if (!activity.success) errors.active = m.activeInvalid;

  if (Object.keys(errors).length > 0 || !specialties.ok || !areas.ok || !status.success || !activity.success) {
    return { ok: false, fieldErrors: errors, values };
  }

  return {
    ok: true,
    values,
    data: {
      name,
      slug: slugText || null,
      email,
      phone,
      whatsapp,
      description: description || null,
      specialties: specialties.items,
      serviceAreas: areas.items,
      sortOrder,
      isPublished: status.data === "published",
      isActive: activity.data === "active",
    },
  };
}
