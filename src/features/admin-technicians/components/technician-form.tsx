"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  allowedImageMimes,
  imageMessages,
  MAX_IMAGE_BYTES,
} from "@/features/products/image-rules";
import { formatNumber } from "@/lib/utils/format";

import { type TechnicianField, type TechnicianFormValues, slugify } from "../schema";
import {
  type TechnicianAccountLink,
  type TechnicianFormState,
  initialTechnicianFormState,
} from "../types";
import {
  type TechnicianPhotoActions,
  uploadTechnicianPhoto,
} from "./technician-photo-manager";

type TechnicianFormProps = {
  mode: "create" | "edit";
  action: (previous: TechnicianFormState, formData: FormData) => Promise<TechnicianFormState>;
  defaults: TechnicianFormValues;
  /** Edit only: how the record stands with a login account. */
  accountLink?: TechnicianAccountLink;
  /**
   * Create only: the photo upload actions, unbound. The photo goes up with
   * the new technician id right after the record is saved, in the same form.
   */
  photoActions?: {
    request: (technicianId: string, input: { mime: string; size: number }) => ReturnType<TechnicianPhotoActions["request"]>;
    finalize: (technicianId: string, input: { path: string }) => ReturnType<TechnicianPhotoActions["finalize"]>;
    abandon: (technicianId: string, input: { path: string }) => ReturnType<TechnicianPhotoActions["abandon"]>;
  };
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

const emailHint =
  "لو مسجل بيه هيتربط فورًا وياخد دور فني، ولو لسه ما سجلش هيتحفظ وأول ما يسجل بنفس الإيميل هيتربط تلقائيًا. سيبه فاضي لو من غير حساب.";

export function TechnicianForm({ mode, action, defaults, accountLink, photoActions }: TechnicianFormProps) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(action, initialTechnicianFormState);
  const values = state.values ?? defaults;
  const errors = state.fieldErrors ?? {};

  const [name, setName] = useState(values.name);
  const [slug, setSlug] = useState(values.slug);
  // A slug that already exists, or one the person typed, is never overwritten.
  const slugTouched = useRef(mode === "edit" || defaults.slug !== "");

  const [photoPreview, setPhotoPreview] = useState<{ url: string; name: string; sizeKb: number } | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const navigated = useRef(false);

  useEffect(
    () => () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview.url);
    },
    [photoPreview],
  );

  // Create succeeded: upload the optional photo with the new id, then land
  // on the edit page with the link outcome in the banner. A photo failure
  // never undoes the technician; the banner says to upload it from there.
  useEffect(() => {
    if (mode !== "create" || state.status !== "success" || !state.technicianId || navigated.current) {
      return;
    }
    navigated.current = true;
    const id = state.technicianId;
    const link = state.linkStatus ?? "none";
    const file = photoRef.current?.files?.[0];
    if (!file || !photoActions) {
      router.push(`/admin/technicians/${id}?created=1&link=${link}`);
      return;
    }
    setUploadingPhoto(true);
    uploadTechnicianPhoto(file, {
      request: (input) => photoActions.request(id, input),
      finalize: (input) => photoActions.finalize(id, input),
      abandon: (input) => photoActions.abandon(id, input),
    })
      .then((outcome) => {
        router.push(
          `/admin/technicians/${id}?created=1&link=${link}${outcome.saved ? "" : "&photo=failed"}`,
        );
      })
      .catch(() => {
        router.push(`/admin/technicians/${id}?created=1&link=${link}&photo=failed`);
      });
  }, [mode, state, photoActions, router]);

  function handlePhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setPhotoPreview(null);
    setPhotoError(null);
    if (!file) return;
    if (!(allowedImageMimes as string[]).includes(file.type)) setPhotoError(imageMessages.type);
    else if (file.size > MAX_IMAGE_BYTES) setPhotoError(imageMessages.tooLarge);
    else if (file.size === 0) setPhotoError(imageMessages.empty);
    else {
      setPhotoPreview({
        url: URL.createObjectURL(file),
        name: file.name,
        sizeKb: Math.ceil(file.size / 1024),
      });
    }
  }

  const busy = pending || uploadingPhoto;
  const linked = mode === "edit" && accountLink?.status === "linked";

  return (
    <form
      action={formAction}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        if (photoError) event.preventDefault();
      }}
    >
      {state.message && (
        <div
          role={state.status === "error" ? "alert" : "status"}
          className={
            state.status === "error"
              ? "rounded-md border border-destructive p-3 text-sm font-bold text-destructive"
              : "rounded-md border border-primary p-3 text-sm font-bold text-primary"
          }
        >
          <p>{state.message}</p>
          {mode === "create" && state.status === "success" && state.technicianId && (
            <Button asChild variant="link" className="px-0">
              <Link href={`/admin/technicians/${state.technicianId}`}>فتح صفحة الفني</Link>
            </Button>
          )}
        </div>
      )}

      {mode === "create" && (
        <>
          {/* The easy form hides these: the slug is generated, the record is
              active and sorts after the existing ones by name. */}
          <input type="hidden" name="slug" value="" />
          <input type="hidden" name="sortOrder" value="0" />
          <input type="hidden" name="active" value="active" />
        </>
      )}

      <fieldset disabled={busy} className="flex flex-col gap-4">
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

        {mode === "edit" && (
          <Field
            name="slug"
            label="رابط الصفحة"
            hint="تغييره يغيّر عنوان صفحة الفني. إن تركته فارغًا يبقى الرابط الحالي."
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
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            name="phone"
            label="رقم التليفون"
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

        {linked ? (
          <div className="flex flex-col gap-1">
            <Label htmlFor="technician-email-linked">إيميل حساب الفني</Label>
            {/* The linked email travels unchanged; the visible input is read-only. */}
            <input type="hidden" name="email" value={accountLink?.email ?? values.email} />
            <Input
              id="technician-email-linked"
              type="email"
              dir="ltr"
              className="text-end"
              value={accountLink?.email ?? ""}
              readOnly
              disabled
            />
            <p className="text-sm font-bold text-primary">
              مربوط بحساب، ودوره فني. تغيير الحساب أو فك الربط من صفحة «الحسابات والصلاحيات»
              للمالك.
            </p>
            {errors.email && <p className="text-sm font-bold text-destructive">{errors.email}</p>}
          </div>
        ) : (
          <Field
            name="email"
            label="إيميل الفني"
            hint={
              mode === "edit" && accountLink?.status === "pending"
                ? "في انتظار تسجيل الفني بنفس الإيميل، وهيتربط تلقائيًا أول ما يسجل. تقدر تغيّر الإيميل أو تمسحه لإلغاء الربط المعلّق."
                : emailHint
            }
            error={errors.email}
          >
            {(props) => (
              <Input
                {...props}
                defaultValue={values.email}
                type="email"
                dir="ltr"
                className="text-end"
                autoComplete="off"
                placeholder="name@example.com"
              />
            )}
          </Field>
        )}

        <Field name="specialties" label="التخصصات" required hint="تخصص في كل سطر (حتى 10)." error={errors.specialties}>
          {(props) => <Textarea {...props} defaultValue={values.specialties} rows={3} className="min-h-24" />}
        </Field>

        <Field
          name="serviceAreas"
          label="مناطق الخدمة"
          required
          hint="منطقة في كل سطر (حتى 10)."
          error={errors.serviceAreas}
        >
          {(props) => <Textarea {...props} defaultValue={values.serviceAreas} rows={2} className="min-h-20" />}
        </Field>

        <Field name="description" label="نبذة" hint="اختيارية." error={errors.description}>
          {(props) => <Textarea {...props} defaultValue={values.description} maxLength={1000} rows={2} className="min-h-20" />}
        </Field>

        {mode === "create" && photoActions && (
          <div className="flex flex-col gap-1">
            <p className="text-sm font-bold">
              صورة الفني <span className="font-normal text-muted-foreground">(اختيارية، JPG أو PNG أو WebP، حتى 5 ميجابايت)</span>
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <input
                id="technician-photo"
                ref={photoRef}
                type="file"
                accept={allowedImageMimes.join(",")}
                onChange={handlePhotoChange}
                aria-describedby={photoError ? "technician-photo-error" : undefined}
                aria-invalid={Boolean(photoError)}
                className="peer sr-only"
              />
              <label
                htmlFor="technician-photo"
                className="inline-flex h-11 cursor-pointer items-center rounded-full border border-input bg-card px-5 text-sm font-extrabold transition-colors hover:border-primary hover:text-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring"
              >
                اختيار صورة
              </label>
              <span className="text-sm text-muted-foreground">
                {photoPreview ? "الصورة جاهزة للرفع مع الحفظ" : "لسه ما اخترتش صورة"}
              </span>
            </div>
            {photoError && (
              <p id="technician-photo-error" className="text-sm font-bold text-destructive">
                {photoError}
              </p>
            )}
            {photoPreview && (
              <div className="flex items-center gap-3 rounded-md border border-input p-2">
                <div className="relative size-24 shrink-0 overflow-hidden rounded-full bg-muted">
                  <Image src={photoPreview.url} alt="معاينة صورة الفني قبل الرفع" fill unoptimized className="object-cover" />
                </div>
                <p className="min-w-0 text-sm text-muted-foreground">
                  <bdi dir="ltr" className="break-all">
                    {photoPreview.name}
                  </bdi>
                  <br />
                  {formatNumber(photoPreview.sizeKb)} كيلوبايت
                </p>
              </div>
            )}
          </div>
        )}

        {mode === "create" ? (
          <Field name="status" label="الظهور في الموقع" required error={errors.status}>
            {(props) => (
              <Select {...props} defaultValue={values.status}>
                <option value="published">منشور (يظهر للزوار في دليل الفنيين)</option>
                <option value="draft">مخفي (لا يظهر للزوار لحد ما تنشره)</option>
              </Select>
            )}
          </Field>
        ) : (
          <div className="grid gap-4 sm:grid-cols-3">
            <Field name="status" label="حالة النشر" required error={errors.status}>
              {(props) => (
                <Select {...props} defaultValue={values.status}>
                  <option value="draft">مخفي (لا يظهر للزوار)</option>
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
        )}
      </fieldset>

      <div className="flex flex-wrap gap-3">
        <Button
          type="submit"
          size="lg"
          className="h-12 w-full px-6 sm:w-auto"
          disabled={busy || photoError !== null}
        >
          {uploadingPhoto
            ? "جارٍ رفع الصورة…"
            : pending
              ? "جارٍ الحفظ…"
              : mode === "create"
                ? "إضافة الفني"
                : "حفظ التغييرات"}
        </Button>
      </div>
    </form>
  );
}
