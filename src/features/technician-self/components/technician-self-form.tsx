"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { updateOwnTechnician } from "../actions";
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

/** The linked technician edits their own name, description, specialties and areas. */
export function TechnicianSelfForm({ defaults }: { defaults: TechnicianSelfFormValues }) {
  const [state, formAction, pending] = useActionState(
    updateOwnTechnician,
    initialTechnicianSelfFormState,
  );
  const values = state.values ?? defaults;
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={
            state.status === "error"
              ? "rounded-md border border-destructive p-3 text-sm font-bold text-destructive"
              : "rounded-md border border-primary p-3 text-sm font-bold text-primary"
          }
        >
          {state.message}
        </p>
      )}

      <fieldset disabled={pending} className="flex flex-col gap-5">
        <Field name="name" label="اسمك" required error={errors.name}>
          {(props) => <Input {...props} defaultValue={values.name} maxLength={100} autoComplete="name" />}
        </Field>

        <Field
          name="specialties"
          label="التخصصات"
          required
          hint="تخصص في كل سطر (حتى 10)."
          error={errors.specialties}
        >
          {(props) => <Textarea {...props} defaultValue={values.specialties} rows={4} />}
        </Field>

        <Field
          name="serviceAreas"
          label="مناطق الخدمة"
          required
          hint="منطقة في كل سطر (حتى 10)."
          error={errors.serviceAreas}
        >
          {(props) => <Textarea {...props} defaultValue={values.serviceAreas} rows={3} />}
        </Field>

        <Field name="description" label="نبذة عنك" error={errors.description}>
          {(props) => <Textarea {...props} defaultValue={values.description} maxLength={1000} />}
        </Field>
      </fieldset>

      <Button type="submit" size="lg" disabled={pending} className="w-fit">
        {pending ? "جارٍ الحفظ…" : "حفظ بياناتي"}
      </Button>
    </form>
  );
}
