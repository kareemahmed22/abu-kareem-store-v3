"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { runUpload } from "@/features/admin-products/components/upload-flow";
import {
  allowedImageMimes,
  imageMessages,
  MAX_IMAGE_BYTES,
} from "@/features/products/image-rules";
import { TECHNICIAN_PHOTOS_BUCKET } from "@/features/technicians/photo-rules";
import { TechnicianAvatar } from "@/features/technicians/components/technician-avatar";
import { createClient } from "@/lib/supabase/client";
import { formatNumber } from "@/lib/utils/format";

import type { TechnicianPhotoTicket } from "../photo-service";
import type { TechnicianPhotoState } from "../types";

export type TechnicianPhotoActions = {
  request: (input: { mime: string; size: number }) => Promise<TechnicianPhotoTicket>;
  finalize: (input: { path: string }) => Promise<TechnicianPhotoState>;
  abandon: (input: { path: string }) => Promise<TechnicianPhotoState>;
};

/**
 * Upload one technician photo the reviewed way: one-file permission, bytes
 * straight from the browser to Storage, server checks the stored file.
 * Shared by the photo manager and the add-technician form.
 */
export async function uploadTechnicianPhoto(
  file: File,
  actions: TechnicianPhotoActions,
  signal?: AbortSignal,
) {
  return runUpload({
    cancelled: () => signal?.aborted ?? false,
    request: () => actions.request({ mime: file.type, size: file.size }),
    send: async (ticket) => {
      const storage = createClient({
        fetch: (input, init) => fetch(input, { ...init, signal }),
      }).storage;
      const sent = await storage
        .from(TECHNICIAN_PHOTOS_BUCKET)
        .uploadToSignedUrl(ticket.path, ticket.token, file, { contentType: file.type });
      if (sent.error) throw sent.error;
    },
    // runUpload's ImageState shape matches TechnicianPhotoState; alt is unused here.
    finalize: (path) => actions.finalize({ path }),
    abandon: (path) => actions.abandon({ path }),
  });
}

type Props = {
  technicianName: string;
  photoUrl: string | null;
  /** Overrides the "current photo" note (the technician's proposal flow). */
  note?: string;
  /** Overrides the delete button label (the technician asks, the owner decides). */
  deleteLabel?: string;
  request: (input: { mime: string; size: number }) => Promise<TechnicianPhotoTicket>;
  finalize: (input: { path: string }) => Promise<TechnicianPhotoState>;
  abandon: (input: { path: string }) => Promise<TechnicianPhotoState>;
  remove: () => Promise<TechnicianPhotoState>;
};

/**
 * One photo per technician: preview, upload/replace and delete. The bytes go
 * straight from the browser to Storage with a one-file permission, exactly like
 * product images; checks here are for convenience, the server re-checks the file.
 */
export function TechnicianPhotoManager({ technicianName, photoUrl, note, deleteLabel, request, finalize, abandon, remove }: Props) {
  const router = useRouter();
  const [preview, setPreview] = useState<{ url: string; name: string; sizeKb: number } | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setPreview(null);
    setClientError(null);
    setResult(null);
    if (!file) return;
    if (!(allowedImageMimes as string[]).includes(file.type)) setClientError(imageMessages.type);
    else if (file.size > MAX_IMAGE_BYTES) setClientError(imageMessages.tooLarge);
    else if (file.size === 0) setClientError(imageMessages.empty);
    else setPreview({ url: URL.createObjectURL(file), name: file.name, sizeKb: Math.ceil(file.size / 1024) });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (busy || !file || clientError) return;
    setResult(null);
    setBusy(true);
    const abort = new AbortController();
    controller.current = abort;
    const outcome = await uploadTechnicianPhoto(file, { request, finalize, abandon }, abort.signal);
    setResult({ ok: outcome.ok, message: outcome.message });
    if (outcome.saved) {
      if (fileRef.current) fileRef.current.value = "";
      setPreview(null);
      router.refresh();
    }
    controller.current = null;
    setBusy(false);
  }

  async function handleDelete() {
    if (busy) return;
    setResult(null);
    setBusy(true);
    const state = await remove().catch(() => null);
    setBusy(false);
    if (!state) {
      setResult({ ok: false, message: "تعذر حذف الصورة. حاول مرة أخرى." });
      return;
    }
    setResult({ ok: state.status === "success", message: state.message ?? "" });
    if (state.status === "success") router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      {result && (
        <p
          role={result.ok ? "status" : "alert"}
          className={
            result.ok
              ? "rounded-md border border-primary p-3 text-sm font-bold text-primary"
              : "rounded-md border border-destructive p-3 text-sm font-bold text-destructive"
          }
        >
          {result.message}
        </p>
      )}

      <div className="flex items-center gap-4">
        <TechnicianAvatar name={technicianName} photoUrl={photoUrl} className="size-20" />
        <p className="text-sm text-muted-foreground">
          {note ??
            (photoUrl
              ? "دي الصورة الحالية، وبتظهر في كارت الفني وصفحته لو منشور ومفعّل."
              : "لسه مفيش صورة، وبيظهر أول حرف من الاسم بدلها.")}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" aria-busy={busy}>
        <div className="flex flex-col gap-1">
          <p className="text-sm font-bold">
            {photoUrl ? "تغيير الصورة" : "صورة الفني"}{" "}
            <span className="font-normal text-muted-foreground">(JPG أو PNG أو WebP، حتى 5 ميجابايت)</span>
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <input
              id="technician-photo-file"
              ref={fileRef}
              name="file"
              type="file"
              accept={allowedImageMimes.join(",")}
              required
              disabled={busy}
              onChange={handleChange}
              aria-describedby={clientError ? "technician-photo-error" : undefined}
              aria-invalid={Boolean(clientError)}
              className="peer sr-only"
            />
            <label
              htmlFor="technician-photo-file"
              className="inline-flex h-11 cursor-pointer items-center rounded-full border border-input bg-card px-5 text-sm font-extrabold transition-colors hover:border-primary hover:text-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring"
            >
              اختيار صورة
            </label>
            <span className="text-sm text-muted-foreground">
              {preview ? "الصورة جاهزة للرفع" : "لسه ما اخترتش صورة"}
            </span>
          </div>
          {clientError && (
            <p id="technician-photo-error" className="text-sm font-bold text-destructive">
              {clientError}
            </p>
          )}
        </div>

        {preview && (
          <div className="flex items-center gap-3 rounded-md border border-input p-2">
            <div className="relative size-24 shrink-0 overflow-hidden rounded-full bg-muted">
              <Image src={preview.url} alt="معاينة الصورة قبل الرفع" fill unoptimized className="object-cover" />
            </div>
            <p className="min-w-0 text-sm text-muted-foreground">
              <bdi dir="ltr" className="break-all">
                {preview.name}
              </bdi>
              <br />
              {formatNumber(preview.sizeKb)} كيلوبايت
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy || clientError !== null} className="w-fit">
            {busy ? "جارٍ الرفع…" : photoUrl ? "رفع الصورة الجديدة" : "رفع الصورة"}
          </Button>
          {busy && (
            <Button type="button" variant="outline" onClick={() => controller.current?.abort()}>
              إلغاء الرفع
            </Button>
          )}
          {photoUrl && !busy && (
            <Button type="button" variant="outline" onClick={handleDelete}>
              {deleteLabel ?? "حذف الصورة"}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
