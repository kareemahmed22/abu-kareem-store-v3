import {
  MAX_DESCRIPTION_LENGTH,
  technicianMessages,
} from "@/features/admin-technicians/schema";
import { normalizeEgyptianMobile } from "@/features/technicians/contact";

/**
 * What a linked technician may propose changing about themselves: their bio
 * and phone here, their photo beside it. Nothing is published directly --
 * every proposal waits for the owner's approval -- and the name,
 * specialties, service areas and everything else stay with the shop. The
 * database refuses direct writes too (see the change-requests migration).
 */
export const technicianSelfFields = ["description", "phone"] as const;

export type TechnicianSelfField = (typeof technicianSelfFields)[number];
export type TechnicianSelfFormValues = Record<TechnicianSelfField, string>;
export type TechnicianSelfFieldErrors = Partial<Record<TechnicianSelfField, string>>;

export function readTechnicianSelfValues(
  source: FormData | Partial<Record<TechnicianSelfField, unknown>>,
): TechnicianSelfFormValues {
  const read = (field: TechnicianSelfField) =>
    source instanceof FormData
      ? typeof source.get(field) === "string"
        ? (source.get(field) as string)
        : ""
      : typeof source[field] === "string"
        ? (source[field] as string)
        : "";
  return Object.fromEntries(
    technicianSelfFields.map((field) => [field, read(field)]),
  ) as TechnicianSelfFormValues;
}

export type ParsedTechnicianSelf = {
  description: string | null;
  phone: string;
};

export type TechnicianSelfParse =
  | { ok: true; data: ParsedTechnicianSelf; values: TechnicianSelfFormValues }
  | { ok: false; fieldErrors: TechnicianSelfFieldErrors; values: TechnicianSelfFormValues };

export function parseTechnicianSelfForm(
  source: FormData | Partial<Record<TechnicianSelfField, unknown>>,
): TechnicianSelfParse {
  const values = readTechnicianSelfValues(source);
  const errors: TechnicianSelfFieldErrors = {};
  const m = technicianMessages;

  const description = values.description.trim();
  if (Array.from(description).length > MAX_DESCRIPTION_LENGTH) {
    errors.description = m.descriptionTooLong;
  }

  let phone = "";
  if (!values.phone.trim()) errors.phone = m.phoneRequired;
  else {
    const normalized = normalizeEgyptianMobile(values.phone);
    if (normalized) phone = normalized;
    else errors.phone = m.phoneInvalid;
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, fieldErrors: errors, values };
  }

  return {
    ok: true,
    values,
    data: { description: description || null, phone },
  };
}
