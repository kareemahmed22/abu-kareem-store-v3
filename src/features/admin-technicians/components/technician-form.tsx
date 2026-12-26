"use client";

import { useActionState, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import { type TechnicianField, type TechnicianFormValues, slugify } from "../schema";
import { type TechnicianFormState, initialTechnicianFormState } from "../types";

type TechnicianFormProps = {
  mode: "create" | "edit";
  action: (previous: TechnicianFormState, formData: FormData) => Promise<TechnicianFormState>;
  defaults: TechnicianFormValues;
};

function Field({
  name,
  label,
  hint,
  error,
  required,
  children,
}: {
  name: TechnicianField;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: (props: {
    id: string;
    name: TechnicianField;
    "aria-invalid": boolean;
    "aria-describedby": string | undefined;
    "aria-required": boolean;
  }) => React.ReactNode;
}) {
  const id = `technician-${name}`;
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

export function TechnicianForm({ mode, action, defaults }: TechnicianFormProps) {
  const [state, formAction, pending] = useActionState(action, initialTechnicianFormState);
  const values = state.values ?? defaults;
  const errors = state.fieldErrors ?? {};

  const [name, setName] = useState(values.name);
  const [slug, setSlug] = useState(values.slug);
  // A slug that already exists, or one the person typed, is never overwritten.
  const slugTouched = useRef(mode === "edit" || defaults.slug !== "");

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
        <Field name="name" label="اسم الفني" required error={errors.name}>
          {(props) => (
            <Input
              {...props}
              value={name}
              maxLength={100}
              autoComplete="off"
              onChange={(event) => {
                setName(event.target.value);
                if (!slugTouched.current) setSlug(slugify(event.target.value));
              }}
            />
          )}
        </Field>

        <Field
          name="slug"
          label="رابط الصفحة"
          hint={
            mode === "create"
              ? "حروف إنجليزية وأرقام وشرطات. إن تركته فارغًا يُنشأ رابط تلقائي."
              : "تغييره يغيّر عنوان صفحة الفني. إن تركته فارغًا يبقى الرابط الحالي."
          }
          error={errors.slug}
        >
          {(props) => (
            <Input
              {...props}
              value={slug}
              dir="ltr"
              className="text-end"
              maxLength={80}
              autoComplete="off"
              onChange={(event) => {
                slugTouched.current = true;
                setSlug(event.target.value);
              }}
            />
          )}
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            name="phone"
            label="رقم الهاتف"
            required
            hint="يظهر للزوار على صفحة الفني عند نشره."
            error={errors.phone}
          >
            {(props) => (
              <Input
                {...props}
                defaultValue={values.phone}
                type="tel"
                inputMode="tel"
                dir="ltr"
                className="text-end"
                autoComplete="off"
                placeholder="01012345678"
              />
            )}
          </Field>
          <Field
            name="whatsapp"
            label="رقم واتساب"
            hint="اختياري. بدونه لا يظهر زر واتساب."
            error={errors.whatsapp}
          >
            {(props) => (
              <Input
                {...props}
                defaultValue={values.whatsapp}
                type="tel"
                inputMode="tel"
                dir="ltr"
                className="text-end"
                autoComplete="off"
                placeholder="01012345678"
              />
            )}
          </Field>
        </div>

        <Field name="specialties" label="التخصصات" required hint="تخصص في كل سطر (حتى 10)." error={errors.specialties}>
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

        <Field name="description" label="نبذة" error={errors.description}>
          {(props) => <Textarea {...props} defaultValue={values.description} maxLength={1000} />}
        </Field>

        <div className="grid gap-5 sm:grid-cols-3">
          <Field name="status" label="حالة النشر" required error={errors.status}>
            {(props) => (
              <Select {...props} defaultValue={values.status}>
                <option value="draft">مسودة (لا تظهر للزوار)</option>
                <option value="published">منشور</option>
              </Select>
            )}
          </Field>
          <Field name="active" label="التفعيل" required error={errors.active}>
            {(props) => (
              <Select {...props} defaultValue={values.active}>
                <option value="active">مفعّل</option>
                <option value="inactive">معطّل (يُخفى عن الزوار)</option>
              </Select>
            )}
          </Field>
          <Field name="sortOrder" label="ترتيب العرض" hint="الأصغر أولًا." error={errors.sortOrder}>
            {(props) => (
              <Input
                {...props}
                defaultValue={values.sortOrder}
                inputMode="numeric"
                dir="ltr"
                className="text-end"
                autoComplete="off"
              />
            )}
          </Field>
        </div>
      </fieldset>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "جارٍ الحفظ…" : mode === "create" ? "إضافة الفني" : "حفظ التغييرات"}
        </Button>
      </div>
    </form>
  );
}
