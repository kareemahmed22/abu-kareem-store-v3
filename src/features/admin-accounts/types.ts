import type { UserRole } from "@/features/auth/roles";

import type { AccountFieldErrors, AccountFormValues } from "./schema";

/** What an account form action tells the form. `values` echoes the input back after an error. */
export type AccountFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: AccountFieldErrors;
  values?: AccountFormValues;
};

export const initialAccountFormState: AccountFormState = { status: "idle" };

/** One account as the owner sees it, email included (joined in the RPC). */
export type AdminAccount = {
  id: string;
  email: string | null;
  fullName: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  /** The technician record linked to this account, if any. */
  technicianId: string | null;
  technicianName: string | null;
};

/** One technician record the owner may link, in the grant form. */
export type TechnicianAccountOption = {
  id: string;
  name: string;
  /** Already linked to an account, so it cannot be granted again. */
  isLinked: boolean;
  /** An email is saved waiting for the technician to register with it. */
  isPending: boolean;
};
