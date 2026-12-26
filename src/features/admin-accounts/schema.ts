import { z } from "zod";

export const accountFields = ["email", "role", "isActive", "technicianId"] as const;
export type AccountField = (typeof accountFields)[number];
export type AccountFormValues = Record<AccountField, string>;
export type AccountFieldErrors = Partial<Record<AccountField, string>>;

export const accountFieldMessages = {
  emailRequired: "اكتب البريد الإلكتروني للحساب.",
  emailInvalid: "اكتب بريدًا إلكترونيًا صحيحًا.",
  roleInvalid: "اختر صلاحية صحيحة.",
  activeInvalid: "اختر حالة الحساب.",
  technicianRequired: "اختر سجل الفني اللي هيتربط بالحساب.",
  technicianInvalid: "اختر سجل فني صحيحًا من القائمة.",
} as const;

/**
 * Roles the owner may set from the app. `owner` is SQL-only, by design, and
 * `staff` is not manageable. `technician` additionally needs a linked record:
 * the grant form below creates the link, and the RPC refuses it without one.
 */
export const manageableRoles = ["admin", "technician", "customer"] as const;
export type ManageableRole = (typeof manageableRoles)[number];

const emailSchema = z.email();

export function readAccountValues(
  source: FormData | Partial<Record<AccountField, unknown>>,
): AccountFormValues {
  const get = (field: AccountField) =>
    source instanceof FormData ? source.get(field) : source[field];
  const values = {} as AccountFormValues;
  for (const field of accountFields) {
    const value = get(field);
    values[field] = typeof value === "string" ? value : "";
  }
  return values;
}

export type GrantAdminParse =
  | { ok: true; email: string; values: AccountFormValues }
  | { ok: false; fieldErrors: AccountFieldErrors; values: AccountFormValues };

function parseEmail(values: AccountFormValues) {
  const email = values.email.trim().toLowerCase();
  if (!email) return { ok: false as const, error: accountFieldMessages.emailRequired };
  if (!emailSchema.safeParse(email).success) {
    return { ok: false as const, error: accountFieldMessages.emailInvalid };
  }
  return { ok: true as const, email };
}

export function parseGrantAdminForm(
  source: FormData | Partial<Record<AccountField, unknown>>,
): GrantAdminParse {
  const values = readAccountValues(source);
  const email = parseEmail(values);
  if (!email.ok) return { ok: false, values, fieldErrors: { email: email.error } };
  return { ok: true, email: email.email, values };
}

export type GrantTechnicianParse =
  | { ok: true; email: string; technicianId: string; values: AccountFormValues }
  | { ok: false; fieldErrors: AccountFieldErrors; values: AccountFormValues };

/** Granting the technician role always names the record to link. */
export function parseGrantTechnicianForm(
  source: FormData | Partial<Record<AccountField, unknown>>,
): GrantTechnicianParse {
  const values = readAccountValues(source);
  const fieldErrors: AccountFieldErrors = {};

  const email = parseEmail(values);
  if (!email.ok) fieldErrors.email = email.error;

  const technicianId = values.technicianId.trim();
  if (!technicianId) fieldErrors.technicianId = accountFieldMessages.technicianRequired;
  else if (!z.uuid().safeParse(technicianId).success) {
    fieldErrors.technicianId = accountFieldMessages.technicianInvalid;
  }

  if (!email.ok || Object.keys(fieldErrors).length > 0) return { ok: false, values, fieldErrors };
  return { ok: true, email: email.email, technicianId, values };
}

export type AccountAccessParse =
  | { ok: true; role: ManageableRole; isActive: boolean; values: AccountFormValues }
  | { ok: false; fieldErrors: AccountFieldErrors; values: AccountFormValues };

export function parseAccountAccessForm(
  source: FormData | Partial<Record<AccountField, unknown>>,
): AccountAccessParse {
  const values = readAccountValues(source);
  const fieldErrors: AccountFieldErrors = {};

  const role = z.enum(manageableRoles).safeParse(values.role);
  if (!role.success) fieldErrors.role = accountFieldMessages.roleInvalid;

  const isActive =
    values.isActive === "true" ? true : values.isActive === "false" ? false : null;
  if (isActive === null) fieldErrors.isActive = accountFieldMessages.activeInvalid;

  if (!role.success || isActive === null) return { ok: false, values, fieldErrors };
  return { ok: true, role: role.data, isActive, values };
}
