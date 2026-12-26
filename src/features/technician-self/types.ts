import type { TechnicianSelfFieldErrors, TechnicianSelfFormValues } from "./schema";

/** What the self-edit form action tells the form. `values` echoes the input back after an error. */
export type TechnicianSelfFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: TechnicianSelfFieldErrors;
  values?: TechnicianSelfFormValues;
};

export const initialTechnicianSelfFormState: TechnicianSelfFormState = { status: "idle" };

/**
 * The technician record linked to the signed-in account, as its owner sees
 * it: editable fields plus the shop-controlled ones shown read-only.
 */
export type OwnTechnician = {
  id: string;
  slug: string;
  name: string;
  phone: string;
  whatsapp: string | null;
  description: string | null;
  specialties: readonly string[];
  serviceAreas: readonly string[];
  isActive: boolean;
  isPublished: boolean;
  photoPath: string | null;
  /** Signed URL for the preview; the query fills it when a photo exists. */
  photoUrl: string | null;
};
