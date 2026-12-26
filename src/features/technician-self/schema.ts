import {
  MAX_DESCRIPTION_LENGTH,
  MAX_NAME_LENGTH,
  parseTags,
  technicianMessages,
} from "@/features/admin-technicians/schema";

/**
 * What a linked technician may edit about themselves. Everything else on the
 * record (slug, phone, WhatsApp, activation, publication, sort order, the
 * link itself) stays with the shop; the database trigger refuses it too.
 */
export const technicianSelfFields = ["name", "description", "specialties", "serviceAreas"] as const;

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
  name: string;
  description: string | null;
  specialties: string[];
  serviceAreas: string[];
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

  const name = values.name.trim().replace(/\s+/g, " ");
  if (!name) errors.name = m.nameRequired;
  else if (Array.from(name).length > MAX_NAME_LENGTH) errors.name = m.nameTooLong;

  const description = values.description.trim();
  if (Array.from(description).length > MAX_DESCRIPTION_LENGTH) {
    errors.description = m.descriptionTooLong;
  }

  const specialties = parseTags(values.specialties);
  if (!specialties.ok) {
    errors.specialties =
      specialties.reason === "empty"
        ? m.specialtiesRequired
        : specialties.reason === "too-many"
          ? m.specialtiesTooMany
          : m.tagTooLong;
  }
  const areas = parseTags(values.serviceAreas);
  if (!areas.ok) {
    errors.serviceAreas =
      areas.reason === "empty"
        ? m.serviceAreasRequired
        : areas.reason === "too-many"
          ? m.serviceAreasTooMany
          : m.tagTooLong;
  }

  if (Object.keys(errors).length > 0 || !specialties.ok || !areas.ok) {
    return { ok: false, fieldErrors: errors, values };
  }

  return {
    ok: true,
    values,
    data: {
      name,
      description: description || null,
      specialties: specialties.items,
      serviceAreas: areas.items,
    },
  };
}
