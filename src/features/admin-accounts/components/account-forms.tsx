"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

import { grantAdmin, updateAccountAccess } from "../actions";
import { initialAccountFormState, type AccountFormState, type AdminAccount } from "../types";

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
              الحساب لازم يكون موجودًا ومؤكدًا الأول من لوحة Supabase، وبعدها ياخد نفس صلاحيات
              مدير المحل: منتجات وأسعار وصور وفنيين.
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

/** Role + activation for one account. Never rendered for the owner or self. */
export function AccountAccessForm({ account }: { account: AdminAccount }) {
  const [state, action, pending] = useActionState(
    updateAccountAccess.bind(null, account.id),
    initialAccountFormState,
  );
  const role = state.values?.role ?? (account.role === "admin" ? "admin" : "customer");
  const isActive = state.values?.isActive ?? String(account.isActive);

  return (
    <form action={action} noValidate className="flex flex-col gap-3">
      <Banner state={state} />
      <fieldset disabled={pending} className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`role-${account.id}`}>الصلاحية</Label>
          <Select id={`role-${account.id}`} name="role" defaultValue={role}>
            <option value="admin">مدير المحل</option>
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
    </form>
  );
}
