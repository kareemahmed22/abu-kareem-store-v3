import type { TechnicianFieldErrors, TechnicianFormValues } from "./schema";

/** What a technician form action tells the form. `values` echoes the input back after an error. */
export type TechnicianFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: TechnicianFieldErrors;
  values?: TechnicianFormValues;
};

export const initialTechnicianFormState: TechnicianFormState = { status: "idle" };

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
  updatedAt: string;
};
