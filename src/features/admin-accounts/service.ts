import "server-only";

import { z } from "zod";

import { userRoles } from "@/features/auth/roles";
import type { createClient } from "@/lib/supabase/server";

import { parseAccountAccessForm, parseGrantAdminForm, parseGrantTechnicianForm } from "./schema";
import type { AccountFormState, AdminAccount } from "./types";

type Db = Awaited<ReturnType<typeof createClient>>;
type DbError = { code?: string; message?: string } | null;

export const accountAdminMessages = {
  fix: "راجع الحقول المحددة ثم حاول مرة أخرى.",
  generic: "تعذر إتمام العملية. حاول مرة أخرى بعد قليل.",
  forbidden: "ليست لديك صلاحية لهذه العملية.",
  notFound:
    "لا يوجد حساب مؤكد بهذا البريد. خلّي الشخص يسجل الأول من صفحة الدخول بجوجل بنفس الإيميل، وبعدين حاول تاني.",
  self: "لا يمكنك تغيير صلاحية حسابك أو إيقافه.",
  owner: "حساب المالك لا يُعدَّل من هنا.",
  granted: "تم منح الحساب صلاحيات مدير المحل.",
  technicianGranted: "تم منح الحساب دور فني وربطه بسجل الفني.",
  technicianNotFound: "سجل الفني ده مش موجود. حدّث الصفحة واختر سجلًا موجودًا.",
  technicianLinked: "سجل الفني ده مربوط بحساب تاني بالفعل. اختر سجلًا غير مربوط.",
  accountLinked:
    "الحساب ده مربوط بسجل فني تاني بالفعل. غيّر دوره من قائمة الحسابات لفك الربط الأول، وبعدين اربطه من هنا.",
  technicianNotLinked:
    "الحساب مش مربوط بسجل فني، فلا يمكن جعله فنيًا من هنا. اربطه بسجله من صفحة الفنيين: افتح سجل الفني واكتب إيميله هناك.",
  pendingEmailTaken:
    "الإيميل ده محفوظ كربط معلّق لسجل فني تاني. اختر السجل اللي الإيميل محفوظ له، أو غيّر الإيميل من صفحة الفنيين الأول.",
  saved: "تم حفظ صلاحيات الحساب.",
} as const;

const messages = accountAdminMessages;
const uuid = z.uuid();

/** Only the error class and message reach the log: never request data (emails included). */
function logDbError(scope: string, error: DbError) {
  console.error(`[admin-accounts] ${scope}`, { code: error?.code, message: error?.message });
}

function failure(
  values: AccountFormState["values"],
  fieldErrors: AccountFormState["fieldErrors"],
  message: string,
): AccountFormState {
  return { status: "error", message, fieldErrors, values };
}

/** RPC guard failures carry stable machine messages; map them, never echo them. */
function dbFailure(scope: string, error: DbError, values?: AccountFormState["values"]) {
  logDbError(scope, error);
  const code = error?.message ?? "";
  if (code.includes("technician_not_found")) {
    return failure(values, { technicianId: messages.technicianNotFound }, messages.fix);
  }
  if (code.includes("technician_already_linked")) {
    return failure(values, { technicianId: messages.technicianLinked }, messages.fix);
  }
  if (code.includes("account_already_linked")) {
    return failure(values, { email: messages.accountLinked }, messages.fix);
  }
  if (code.includes("pending_email_taken")) {
    return failure(values, { email: messages.pendingEmailTaken }, messages.fix);
  }
  if (code.includes("technician_not_linked")) {
    return failure(values, {}, messages.technicianNotLinked);
  }
  if (error?.code === "P0002" || code.includes("account_not_found")) {
    return failure(values, { email: messages.notFound }, messages.fix);
  }
  if (code.includes("cannot_modify_self")) return failure(values, {}, messages.self);
  if (code.includes("cannot_modify_owner") || code.includes("owner_role_sql_only")) {
    return failure(values, {}, messages.owner);
  }
  if (error?.code === "42501") return failure(values, {}, messages.forbidden);
  return failure(values, {}, messages.generic);
}

const accountRowSchema = z.object({
  id: z.uuid(),
  email: z.string().nullable(),
  full_name: z.string().nullable(),
  role: z.enum(userRoles),
  is_active: z.boolean(),
  created_at: z.string(),
  // Optional so the page still loads if this code ships before the
  // technician-accounts migration is applied; the RPC returns them after it.
  technician_id: z.uuid().nullable().optional(),
  technician_name: z.string().nullable().optional(),
});

function toAdminAccount(row: z.infer<typeof accountRowSchema>): AdminAccount {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    isActive: row.is_active,
    createdAt: row.created_at,
    technicianId: row.technician_id ?? null,
    technicianName: row.technician_name ?? null,
  };
}

/** Every account, owner first. The RPC itself refuses non-owners. */
export async function listAdminAccounts(db: Db): Promise<AdminAccount[]> {
  const { data, error } = await db.rpc("list_accounts");
  if (error) {
    logDbError("list accounts", error);
    throw new Error("Could not load accounts");
  }
  const rows = z.array(accountRowSchema).safeParse(data ?? []);
  if (!rows.success) throw new Error("Could not load accounts");
  return rows.data.map(toAdminAccount);
}

/**
 * Give an existing, confirmed account the same shop permissions as an admin.
 * The person registers themselves first (Google from the login page); the
 * app holds no privileged key, on purpose.
 */
export async function grantAdminRecord(
  db: Db,
  actorId: string,
  source: FormData,
): Promise<AccountFormState> {
  const parsed = parseGrantAdminForm(source);
  if (!parsed.ok) return failure(parsed.values, parsed.fieldErrors, messages.fix);

  const { error } = await db.rpc("grant_admin_by_email", { target_email: parsed.email });
  if (error) return dbFailure("grant admin", error, parsed.values);
  void actorId; // The RPC re-checks the caller; the id is here for symmetry and tests.
  return { status: "success", message: messages.granted, values: parsed.values };
}

/**
 * Give an existing, confirmed account the technician role and link it to an
 * existing technician record. The RPC refuses owners, self, unconfirmed
 * accounts, a record linked to another account and an account linked to
 * another record.
 */
export async function grantTechnicianRecord(
  db: Db,
  actorId: string,
  source: FormData,
): Promise<AccountFormState> {
  const parsed = parseGrantTechnicianForm(source);
  if (!parsed.ok) return failure(parsed.values, parsed.fieldErrors, messages.fix);

  const { error } = await db.rpc("grant_technician_by_email", {
    target_email: parsed.email,
    target_technician_id: parsed.technicianId,
  });
  if (error) return dbFailure("grant technician", error, parsed.values);
  void actorId; // The RPC re-checks the caller; the id is here for symmetry and tests.
  return { status: "success", message: messages.technicianGranted, values: parsed.values };
}

/**
 * Change one account's role (admin/technician/customer) and activation.
 * 'technician' needs an existing link; any other role unlinks the record in
 * the RPC. Owners and self are refused twice: here and in the RPC.
 */
export async function setAccountAccessRecord(
  db: Db,
  actorId: string,
  targetId: string,
  source: FormData,
): Promise<AccountFormState> {
  if (!uuid.safeParse(targetId).success) return failure(undefined, {}, messages.notFound);
  if (targetId === actorId) return failure(undefined, {}, messages.self);

  const parsed = parseAccountAccessForm(source);
  if (!parsed.ok) return failure(parsed.values, parsed.fieldErrors, messages.fix);

  const { error } = await db.rpc("set_account_access", {
    target_id: targetId,
    new_role: parsed.role,
    new_is_active: parsed.isActive,
  });
  if (error) return dbFailure("set account access", error, parsed.values);
  return { status: "success", message: messages.saved, values: parsed.values };
}
