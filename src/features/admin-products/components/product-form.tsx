"use client";

import { useActionState, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatAvailability } from "@/features/products/labels";
import { productAvailabilities } from "@/features/products/types";

import type { ProductField, ProductFormValues } from "../schema";
import { slugify } from "../schema";
import { type FormState, initialFormState } from "../types";

type ProductFormProps = {
  mode: "create" | "edit";
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  categories: ReadonlyArray<{ id: string; name: string }>;
  defaults: ProductFormValues;
};

function Field({
  name,
  label,
  hint,
  error,
  required,
  children,
}: {
  name: ProductField;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: (props: {
    id: string;
    name: ProductField;
    "aria-invalid": boolean;
    "aria-describedby": string | undefined;
    "aria-required": boolean;
  }) => React.ReactNode;
}) {
  const id = `product-${name}`;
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

export function ProductForm({ mode, action, categories, defaults }: ProductFormProps) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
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
        <Field name="name" label="اسم المنتج" required error={errors.name}>
          {(props) => (
            <Input
              {...props}
              value={name}
              maxLength={200}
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
          label="رابط المنتج"
          hint={
            mode === "create"
              ? "حروف إنجليزية وأرقام وشرطات. يُقترح من الاسم إن كان فيه حروف إنجليزية، وإن تركته فارغًا يُنشأ رابط تلقائي."
              : "يظهر في عنوان صفحة المنتج. تغييره يغيّر عنوان الصفحة، وإن تركته فارغًا يبقى الرابط الحالي."
          }
          error={errors.slug}
        >
          {(props) => (
            <Input
              {...props}
              value={slug}
              dir="ltr"
              className="text-end"
              maxLength={120}
              autoComplete="off"
              onChange={(event) => {
                slugTouched.current = true;
                setSlug(event.target.value);
              }}
            />
          )}
        </Field>

        <Field name="categoryId" label="القسم" required error={errors.categoryId}>
          {(props) => (
            <Select {...props} defaultValue={values.categoryId}>
              <option value="">اختر القسم…</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field name="description" label="الوصف" error={errors.description}>
          {(props) => <Textarea {...props} defaultValue={values.description} maxLength={5000} />}
        </Field>

        <Field
          name="price"
          label="السعر بالجنيه"
          hint="اتركه فارغًا إن لم يُحدَّد بعد: يرى العميل «اسأل عن السعر» ولا يمكن طلب المنتج من الموقع. الصفر سعر فعلي (0 جنيه)."
          error={errors.price}
        >
          {(props) => (
            <Input
              {...props}
              defaultValue={values.price}
              inputMode="decimal"
              dir="ltr"
              className="text-end"
              autoComplete="off"
              placeholder="مثال: 1250.50"
            />
          )}
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field name="availability" label="حالة التوفر" required error={errors.availability}>
            {(props) => (
              <Select {...props} defaultValue={values.availability}>
                {productAvailabilities.map((availability) => (
                  <option key={availability} value={availability}>
                    {formatAvailability(availability)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field name="status" label="حالة النشر" required error={errors.status}>
            {(props) => (
              <Select {...props} defaultValue={values.status}>
                <option value="draft">مسودة (لا تظهر للزوار)</option>
                <option value="published">منشور</option>
              </Select>
            )}
          </Field>
        </div>
      </fieldset>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "جارٍ الحفظ…" : mode === "create" ? "إضافة المنتج" : "حفظ التغييرات"}
        </Button>
      </div>
    </form>
  );
}
