"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { cancelOwnTechnicianChange, updateOwnTechnician } from "../actions";
import type { TechnicianSelfField, TechnicianSelfFormValues } from "../schema";
import { initialTechnicianSelfFormState } from "../types";

function Field({
  name,
  label,
  hint,
  error,
  required,
  children,
}: {
  name: TechnicianSelfField;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: (props: {
    id: string;
    name: TechnicianSelfField;
    "aria-invalid": boolean;
    "aria-describedby": string | undefined;
    "aria-required": boolean;
  }) => React.ReactNode;
}) {
  const id = `technician-self-${name}`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ");

  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </Label>
      {children({
        id,
        name,
        "aria-invalid": Boolean(error),
        "aria-describedby": describedBy || undefined,
        "aria-required": Boolean(required),
      })}
      {hint && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm font-bold text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * The linked technician proposes a new bio and phone. Submitting sends the
 * proposal to the owner; the published values stay until they approve. When
 * a proposal is already waiting, the form starts from it and can withdraw it.
 */
export function TechnicianSelfForm({
  defaults,
  hasPendingChange,
}: {
  defaults: TechnicianSelfFormValues;
  hasPendingChange: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    updateOwnTechnician,
    initialTechnicianSelfFormState,
  );
  const [cancelState, cancelAction, cancelPending] = useActionState(
    cancelOwnTechnicianChange,
    initialTechnicianSelfFormState,
  );
  const values = state.values ?? defaults;
  const errors = state.fieldErrors ?? {};
  const message = cancelState.message ?? state.message;
  const messageIsError = cancelState.message
    ? cancelState.status === "error"
    : state.status === "error";

  return (
    <div className="flex flex-col gap-5">
      {message && (
        <p
          role={messageIsError ? "alert" : "status"}
          className={
            messageIsError
              ? "rounded-md border border-destructive p-3 text-sm font-bold text-destructive"
              : "rounded-md border border-primary p-3 text-sm font-bold text-primary"
          }
        >
          {message}
        </p>
      )}

      <form action={formAction} noValidate className="flex flex-col gap-5">
        <fieldset disabled={pending || cancelPending} className="flex flex-col gap-5">
          <Field
            name="description"
            label="نبذة عنك"
            hint="دي النبذة اللي هتظهر في صفحتك بعد موافقة مالك المحل."
            error={errors.description}
          >
            {(props) => <Textarea {...props} defaultValue={values.description} maxLength={1000} />}
          </Field>

          <Field
            name="phone"
            label="رقم تليفونك"
            required
            hint="رقم موبايل مصري، مثل 01012345678. هيتغيّر في الموقع بعد موافقة مالك المحل."
            error={errors.phone}
          >
            {(props) => (
              <Input
                {...props}
                defaultValue={values.phone}
                maxLength={20}
                autoComplete="tel"
                inputMode="tel"
                dir="ltr"
                className="text-end"
              />
            )}
          </Field>
        </fieldset>

        <Button type="submit" size="lg" disabled={pending || cancelPending} className="w-fit">
          {pending ? "جارٍ الإرسال…" : "إرسال التعديل للموافقة"}
        </Button>
      </form>

      {hasPendingChange && (
        <form action={cancelAction}>
          <Button type="submit" variant="outline" disabled={pending || cancelPending} className="w-fit">
            {cancelPending ? "جارٍ الإلغاء…" : "إلغاء طلب التعديل اللي في الانتظار"}
          </Button>
        </form>
      )}
    </div>
  );
}
