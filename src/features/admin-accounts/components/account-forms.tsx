"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

import { grantAdmin, grantTechnician, updateAccountAccess } from "../actions";
import {
  initialAccountFormState,
  type AccountFormState,
  type AdminAccount,
  type TechnicianAccountOption,
} from "../types";

function Banner({ state }: { state: AccountFormState }) {
  if (!state.message) return null;
  const error = state.status === "error";
  return (
    <p
      role={error ? "alert" : "status"}
      className={`rounded-md border p-3 text-sm font-bold ${
        error ? "border-destructive text-destructive" : "border-primary text-primary"
      }`}
    >
      {state.message}
    </p>
  );
}

/** Grant full shop-admin permissions to an account that already exists. */
export function GrantAdminForm() {
  const [state, action, pending] = useActionState(grantAdmin, initialAccountFormState);
  const emailError = state.fieldErrors?.email;

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <Banner state={state} />
      <fieldset disabled={pending} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="grant-email">البريد الإلكتروني للحساب</Label>
          <Input
            id="grant-email"
            name="email"
            type="email"
            dir="ltr"
            autoComplete="email"
            required
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? "grant-email-error" : "grant-email-hint"}
            defaultValue={state.values?.email ?? ""}
            placeholder="name@example.com"
          />
          {emailError ? (
            <p id="grant-email-error" className="text-sm font-bold text-destructive">
              {emailError}
            </p>
          ) : (
            <p id="grant-email-hint" className="text-sm text-muted-foreground">
              الشخص يسجل الأول من صفحة الدخول بجوجل بنفس الإيميل، وبعدها اكتب إيميله هنا
              فياخد نفس صلاحيات مدير المحل: منتجات وأسعار وصور وفنيين. ولو الحساب فني مربوط
              بسجل، منحه مدير هيفك الربط.
            </p>
          )}
        </div>
        <Button type="submit" size="lg" disabled={pending} className="w-fit">
          {pending ? "جارٍ المنح…" : "منح صلاحيات مدير المحل"}
        </Button>
      </fieldset>
    </form>
  );
}

/**
 * Grant the technician role to an existing, confirmed account and link it to
 * one technician record. Linked records are listed but cannot be chosen.
 */
export function GrantTechnicianForm({
  technicians,
}: {
  technicians: readonly TechnicianAccountOption[];
}) {
  const [state, action, pending] = useActionState(grantTechnician, initialAccountFormState);
  const emailError = state.fieldErrors?.email;
  const technicianError = state.fieldErrors?.technicianId;
  const available = technicians.some((technician) => !technician.isLinked);

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <Banner state={state} />
      <fieldset disabled={pending || !available} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="grant-technician-email">البريد الإلكتروني لحساب الفني</Label>
          <Input
            id="grant-technician-email"
            name="email"
            type="email"
            dir="ltr"
            autoComplete="email"
            required
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? "grant-technician-email-error" : undefined}
            defaultValue={state.values?.email ?? ""}
            placeholder="name@example.com"
          />
          {emailError && (
            <p id="grant-technician-email-error" className="text-sm font-bold text-destructive">
              {emailError}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="grant-technician-record">سجل الفني</Label>
          <Select
            id="grant-technician-record"
            name="technicianId"
            required
            aria-invalid={technicianError ? true : undefined}
            aria-describedby={
              technicianError ? "grant-technician-record-error" : "grant-technician-record-hint"
            }
            defaultValue={state.values?.technicianId ?? ""}
          >
            <option value="">اختر سجل الفني</option>
            {technicians.map((technician) => (
              <option key={technician.id} value={technician.id} disabled={technician.isLinked}>
                {technician.isLinked
                  ? `${technician.name} (مربوط بحساب)`
                  : technician.isPending
                    ? `${technician.name} (في انتظار تسجيل الفني)`
                    : technician.name}
              </option>
            ))}
          </Select>
          {technicianError ? (
            <p id="grant-technician-record-error" className="text-sm font-bold text-destructive">
              {technicianError}
            </p>
          ) : (
            <p id="grant-technician-record-hint" className="text-sm text-muted-foreground">
              {available
                ? "الحساب لازم يكون مسجلًا ومؤكدًا الأول (الفني يسجل من صفحة الدخول بجوجل). الفني يقدر يقترح تعديل صورته ونبذته ورقم تليفونه بس من صفحة الفني، والتعديل ما يظهرش إلا بعد موافقتك من جرس الإشعارات في البار اللي فوق. الاسم والتخصصات والمناطق والنشر والتفعيل عند المحل."
                : "مفيش سجل فني غير مربوط دلوقتي. أضف فنيًا جديدًا من صفحة الفنيين، أو فك ربط سجل موجود بتغيير دور حسابه."}
            </p>
          )}
        </div>
        <Button type="submit" size="lg" disabled={pending || !available} className="w-fit">
          {pending ? "جارٍ المنح…" : "منح دور فني وربط السجل"}
        </Button>
      </fieldset>
    </form>
  );
}

/** Role + activation for one account. Never rendered for the owner or self. */
export function AccountAccessForm({ account }: { account: AdminAccount }) {
  const [state, action, pending] = useActionState(
    updateAccountAccess.bind(null, account.id),
    initialAccountFormState,
  );
  const role =
    state.values?.role ??
    (account.role === "admin" || account.role === "technician" ? account.role : "customer");
  const isActive = state.values?.isActive ?? String(account.isActive);

  return (
    <form action={action} noValidate className="flex flex-col gap-3">
      <Banner state={state} />
      <fieldset disabled={pending} className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`role-${account.id}`}>الصلاحية</Label>
          <Select id={`role-${account.id}`} name="role" defaultValue={role}>
            <option value="admin">مدير المحل</option>
            <option value="technician" disabled={!account.technicianId}>
              {account.technicianId ? "فني" : "فني (لازم ربط بسجل الأول)"}
            </option>
            <option value="customer">بدون صلاحيات إدارة</option>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`active-${account.id}`}>حالة الحساب</Label>
          <Select id={`active-${account.id}`} name="isActive" defaultValue={isActive}>
            <option value="true">مفعّل</option>
            <option value="false">موقوف</option>
          </Select>
        </div>
        <Button type="submit" size="sm" variant="secondary" disabled={pending}>
          {pending ? "جارٍ الحفظ…" : "حفظ"}
        </Button>
      </fieldset>
      {account.technicianId && (
        <p className="text-sm text-muted-foreground">
          مربوط بسجل الفني{account.technicianName ? ` «${account.technicianName}»` : ""}. تغيير
          الدور لغير فني هيفك الربط، وإيقاف الحساب بس هيخلي الربط زي ما هو.
        </p>
      )}
      {account.role === "technician" && !account.technicianId && (
        <p className="text-sm font-bold text-destructive">
          الحساب دوره فني من غير ربط بسجل. اربطه بسجله من نموذج الربط فوق أو من صفحة
          الفنيين، أو غيّر دوره من هنا.
        </p>
      )}
    </form>
  );
}
