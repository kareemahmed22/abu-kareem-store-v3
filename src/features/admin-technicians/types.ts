import type { TechnicianFieldErrors, TechnicianFormValues } from "./schema";

/**
 * How a technician record stands with a login account: linked to one,
 * waiting for the technician to register with the saved email, or neither.
 */
export type TechnicianLinkStatus = "linked" | "pending" | "none";

export type TechnicianAccountLink = {
  status: TechnicianLinkStatus;
  /** The linked account's email, or the pending email; null when neither. */
  email: string | null;
};

/** What a technician form action tells the form. `values` echoes the input back after an error. */
export type TechnicianFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: TechnicianFieldErrors;
  values?: TechnicianFormValues;
  /** Set after a successful create, so the form can upload the photo and navigate. */
  technicianId?: string;
  linkStatus?: TechnicianLinkStatus;
};

export const initialTechnicianFormState: TechnicianFormState = { status: "idle" };

/** What a photo action tells the form. Same shape as the product ImageState. */
export type TechnicianPhotoState = {
  status: "idle" | "success" | "error";
  message?: string;
  count: number;
  /** The uploaded file may still be in Storage; the browser asks once more to clean it. */
  leftover?: boolean;
};

/** A technician as the admin sees every row, drafts and deactivated ones included. */
export type AdminTechnician = {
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
  sortOrder: number;
  photoPath: string | null;
  /** Signed URL for the admin preview; only the single-technician query fills it. */
  photoUrl: string | null;
  accountLink: TechnicianAccountLink;
  updatedAt: string;
};
