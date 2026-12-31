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
  forbidden:
    "ليست لديك صلاحية لهذه العملية: منح الصلاحيات وربط الفنيين من صفحة الحسابات للمالك بس. ادخل بحساب المالك وحاول تاني.",
  notFound:
    "مفيش حساب مسجل ومؤكد بالإيميل ده. اتأكد إن الإيميل مكتوب زي ما الشخص سجل بيه بالظبط، ولو لسه ما سجلش خلّيه يسجل الأول من صفحة الدخول بجوجل بنفس الإيميل (الدخول بجوجل بيأكد الإيميل على طول)، وبعدين حاول تاني.",
  emailNotConfirmed:
    "الحساب مسجل بالإيميل ده بس لسه مش مؤكد. خلّي الشخص يأكد إيميله من رسالة التأكيد اللي وصلته، أو يدخل بجوجل بنفس الإيميل، وبعدين حاول تاني.",
  accountGone: "الحساب ده مش موجود دلوقتي، يمكن اتحذف. حدّث الصفحة وحاول تاني.",
  self: "ده حسابك أنت، فلا يمكنك تغيير صلاحيته أو إيقافه أو ربطه بسجل فني. اكتب إيميل الشخص اللي عاوز تمنحه الصلاحية.",
  owner:
    "ده حساب المالك، وصلاحياته لا تُعدَّل من هنا. لو قصدك حساب تاني، اتأكد من الإيميل وحاول تاني.",
  accountIsAdmin:
    "الحساب ده مدير محل، فربطه كفني هينزّله من إدارة المحل. لو ده قصدك فعلًا، غيّر دوره الأول من قائمة الحسابات تحت لـ«بدون صلاحيات إدارة» واحفظ، وبعدين اربطه من هنا.",
  accountInactive:
    "الحساب ده موقوف، فالمنح مش هيتم ومش هيتفعّل تلقائيًا. فعّله الأول من قائمة الحسابات تحت (اختر «مفعّل» واحفظ)، وبعدين امنحه من هنا.",
  roleNotManageable:
    "الصلاحية دي لا تُمنح من هنا: المتاح مدير محل أو فني مربوط بسجل أو بدون صلاحيات إدارة، ودور المالك لا يُمنح من الموقع. اختر صلاحية من القائمة وحاول تاني.",
  notActivated:
    "منح الصلاحيات وربط الفنيين لسه مش مفعّل على قاعدة البيانات: في ميجريشن حسابات لسه ما اتطبقش على Supabase، فالعملية ما تمتش. طبّق أحدث ميجريشنات الحسابات والفنيين الأول، وبعدين جرّب تاني.",
  granted: "تم منح الحساب صلاحيات مدير المحل.",
  technicianGranted: "تم منح الحساب دور فني وربطه بسجل الفني.",
  technicianNotFound: "سجل الفني ده مش موجود. حدّث الصفحة واختر سجلًا موجودًا.",
  technicianLinked:
    "سجل الفني ده مربوط بحساب تاني بالفعل. اختر سجلًا غير مربوط، أو فك ربطه الأول بتغيير دور حسابه من قائمة الحسابات تحت.",
  accountLinked:
    "الحساب ده مربوط بسجل فني تاني بالفعل. غيّر دوره من قائمة الحسابات لفك الربط الأول، وبعدين اربطه من هنا.",
  technicianNotLinked:
    "الحساب مش مربوط بسجل فني، فلا يمكن جعله فنيًا من هنا. اربطه بسجله من نموذج «منح دور فني» فوق، أو من صفحة الفنيين: افتح سجل الفني واكتب إيميله هناك.",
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

/**
 * RPC guard failures carry stable machine messages; map every refusal reason
 * to its own Arabic message with the next step, never echo the machine text.
 * `grant` forms have an email field to attach the reason to; the per-account
 * access form does not, so its reasons go in the banner instead of a field
 * error nobody would see. Only a truly unexpected error stays generic.
 */
function dbFailure(
  scope: string,
  error: DbError,
  values: AccountFormState["values"],
  form: "grant" | "access",
) {
  logDbError(scope, error);
  const code = error?.message ?? "";
  const emailError = (message: string) =>
    form === "grant"
      ? failure(values, { email: message }, messages.fix)
      : failure(values, {}, message);
  // The app shipped before its database migration was applied: the grant RPC
  // (or a column it reads) does not exist yet. Say so plainly instead of a
  // generic failure the owner cannot act on.
  if (
    error?.code === "PGRST202" ||
    error?.code === "PGRST204" ||
    error?.code === "42883" ||
    error?.code === "42703" ||
    code.includes("could not find the function") ||
    code.includes("schema cache")
  ) {
    return failure(values, {}, messages.notActivated);
  }
  if (code.includes("technician_not_found")) {
    return failure(values, { technicianId: messages.technicianNotFound }, messages.fix);
  }
  if (code.includes("technician_already_linked")) {
    return failure(values, { technicianId: messages.technicianLinked }, messages.fix);
  }
  // Unique-constraint races surface the constraint name, not the guard reason.
  if (code.includes("account_already_linked") || code.includes("technicians_profile_id_key")) {
    return emailError(messages.accountLinked);
  }
  if (code.includes("pending_email_taken") || code.includes("technicians_pending_email_key")) {
    return emailError(messages.pendingEmailTaken);
  }
  if (code.includes("technician_not_linked")) {
    return failure(values, {}, messages.technicianNotLinked);
  }
  if (code.includes("email_not_confirmed")) return emailError(messages.emailNotConfirmed);
  if (code.includes("account_is_admin")) return emailError(messages.accountIsAdmin);
  if (code.includes("account_inactive")) return emailError(messages.accountInactive);
  if (code.includes("account_not_found") || error?.code === "P0002") {
    return form === "grant"
      ? failure(values, { email: messages.notFound }, messages.fix)
      : failure(values, {}, messages.accountGone);
  }
  if (code.includes("cannot_modify_self")) return emailError(messages.self);
  if (code.includes("cannot_modify_owner") || code.includes("owner_role_sql_only")) {
    return emailError(messages.owner);
  }
  if (code.includes("role_not_manageable")) {
    return failure(values, { role: messages.roleNotManageable }, messages.fix);
  }
  if (
    code.includes("owner_required") ||
    code.includes("admin_required") ||
    error?.code === "42501"
  ) {
    return failure(values, {}, messages.forbidden);
  }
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
 * app holds no privileged key, on purpose. Unregistered, unconfirmed,
 * owner, self and deactivated accounts are refused with distinct reasons.
 */
export async function grantAdminRecord(
  db: Db,
  actorId: string,
  source: FormData,
): Promise<AccountFormState> {
  const parsed = parseGrantAdminForm(source);
  if (!parsed.ok) return failure(parsed.values, parsed.fieldErrors, messages.fix);

  const { error } = await db.rpc("grant_admin_by_email", { target_email: parsed.email });
  if (error) return dbFailure("grant admin", error, parsed.values, "grant");
  void actorId; // The RPC re-checks the caller; the id is here for symmetry and tests.
  return { status: "success", message: messages.granted, values: parsed.values };
}

/**
 * Give an existing, confirmed account the technician role and link it to an
 * existing technician record. The RPC refuses, each with its own reason:
 * unregistered and unconfirmed emails, owners, self, shop managers,
 * deactivated accounts, a record linked to another account, an account
 * linked to another record, and an email pending on another record.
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
  if (error) return dbFailure("grant technician", error, parsed.values, "grant");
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
  if (!uuid.safeParse(targetId).success) return failure(undefined, {}, messages.accountGone);
  if (targetId === actorId) return failure(undefined, {}, messages.self);

  const parsed = parseAccountAccessForm(source);
  if (!parsed.ok) return failure(parsed.values, parsed.fieldErrors, messages.fix);

  const { error } = await db.rpc("set_account_access", {
    target_id: targetId,
    new_role: parsed.role,
    new_is_active: parsed.isActive,
  });
  if (error) return dbFailure("set account access", error, parsed.values, "access");
  return { status: "success", message: messages.saved, values: parsed.values };
}
