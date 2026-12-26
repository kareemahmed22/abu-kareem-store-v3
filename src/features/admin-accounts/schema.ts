import { z } from "zod";

export const accountFields = ["email", "role", "isActive"] as const;
export type AccountField = (typeof accountFields)[number];
export type AccountFormValues = Record<AccountField, string>;
export type AccountFieldErrors = Partial<Record<AccountField, string>>;

export const accountFieldMessages = {
  emailRequired: "اكتب البريد الإلكتروني للحساب.",
  emailInvalid: "اكتب بريدًا إلكترونيًا صحيحًا.",
  roleInvalid: "اختر صلاحية صحيحة.",
  activeInvalid: "اختر حالة الحساب.",
} as const;

/** Roles the owner may set from the app. `owner` is SQL-only, by design. */
export const manageableRoles = ["admin", "customer"] as const;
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

export function parseGrantAdminForm(
  source: FormData | Partial<Record<AccountField, unknown>>,
): GrantAdminParse {
  const values = readAccountValues(source);
  const email = values.email.trim().toLowerCase();
  if (!email) {
    return { ok: false, values, fieldErrors: { email: accountFieldMessages.emailRequired } };
  }
  if (!emailSchema.safeParse(email).success) {
    return { ok: false, values, fieldErrors: { email: accountFieldMessages.emailInvalid } };
  }
  return { ok: true, email, values };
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
