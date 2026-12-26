"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  allowedImageMimes,
  imageMessages,
  MAX_IMAGE_BYTES,
  PRODUCT_IMAGES_BUCKET,
} from "@/features/products/image-rules";
import { createClient } from "@/lib/supabase/client";
import { formatNumber } from "@/lib/utils/format";

import type { ImageState } from "../types";
import type { UploadTicket } from "../service";
import { runUpload } from "./upload-flow";

type Preview = { url: string; name: string; sizeKb: number } | null;
type Phase = "idle" | "requesting" | "uploading" | "saving";

type Props = {
  productName: string;
  disabled?: boolean;
  /** Step 1: ask the server for a one-file upload permission. */
  request: (input: { mime: string; size: number }) => Promise<UploadTicket>;
  /** Step 3: the server checks the stored file and saves its record. */
  finalize: (input: { path: string; alt: string }) => Promise<ImageState>;
  /** The transfer did not finish: ask the server to remove what may be left. */
  abandon: (input: { path: string }) => Promise<ImageState | unknown>;
};

/**
 * Sends the picture straight from the browser to Supabase Storage. The bytes never pass
 * through a Server Action or a Netlify Function. Everything checked here (type, size) is
 * for convenience only; the server checks the stored file again before saving anything.
 */
export function ImageUploader({ productName, disabled = false, request, finalize, abandon }: Props) {
  const [preview, setPreview] = useState<Preview>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const fileRef = useRef<HTMLInputElement>(null);
  const altRef = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const busy = phase !== "idle";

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
    if (!(allowedImageMimes as string[]).includes(file.type)) {
      setClientError(imageMessages.type);
    } else if (file.size > MAX_IMAGE_BYTES) {
      setClientError(imageMessages.tooLarge);
    } else if (file.size === 0) {
      setClientError(imageMessages.empty);
    } else {
      setPreview({ url: URL.createObjectURL(file), name: file.name, sizeKb: Math.ceil(file.size / 1024) });
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (busy || !file || clientError) return;
    setResult(null);

    const abort = new AbortController();
    controller.current = abort;
    setPhase("requesting");
    const outcome = await runUpload({
      cancelled: () => abort.signal.aborted,
      request: async () => {
        const ticket = await request({ mime: file.type, size: file.size });
        setPhase("uploading");
        return ticket;
      },
      // This client only carries the one-file permission; it has no session of its own.
      // The fetch wrapper is what lets "Cancel" stop the transfer.
      send: async (ticket) => {
        const storage = createClient({ fetch: (input, init) => fetch(input, { ...init, signal: abort.signal }) }).storage;
        const sent = await storage
          .from(PRODUCT_IMAGES_BUCKET)
          .uploadToSignedUrl(ticket.path, ticket.token, file, { contentType: file.type });
        if (sent.error) throw sent.error;
        setPhase("saving");
      },
      finalize: (path) => finalize({ path, alt: altRef.current?.value ?? "" }),
      abandon: (path) => abandon({ path }),
    });
    setResult({ ok: outcome.ok, message: outcome.message });
    if (outcome.saved) {
      if (fileRef.current) fileRef.current.value = "";
      if (altRef.current) altRef.current.value = "";
      setPreview(null);
    }
    controller.current = null;
    setPhase("idle");
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4" aria-busy={busy}>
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

      <div className="flex flex-col gap-1">
        <Label htmlFor="image-file">صورة جديدة (JPG أو PNG أو WebP، حتى 5 ميجابايت)</Label>
        <input
          id="image-file"
          ref={fileRef}
          name="file"
          type="file"
          accept={allowedImageMimes.join(",")}
          required
          disabled={disabled || busy}
          onChange={handleChange}
          aria-describedby={clientError ? "image-file-error" : undefined}
          aria-invalid={Boolean(clientError)}
          className="block w-full rounded-md border border-input bg-card p-2 text-base file:me-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:font-bold"
        />
        {clientError && (
          <p id="image-file-error" className="text-sm font-bold text-destructive">
            {clientError}
          </p>
        )}
      </div>

      {preview && (
        <div className="flex items-center gap-3 rounded-md border border-input p-2">
          <div className="relative size-24 shrink-0 overflow-hidden rounded-md bg-muted">
            <Image src={preview.url} alt="معاينة الصورة قبل الرفع" fill unoptimized className="object-contain" />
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

      <div className="flex flex-col gap-1">
        <Label htmlFor="image-alt">وصف الصورة</Label>
        <Input id="image-alt" ref={altRef} name="alt" maxLength={300} placeholder={productName} disabled={disabled || busy} />
        <p className="text-sm text-muted-foreground">
          يقرؤه قارئ الشاشة ويظهر إن تعذر تحميل الصورة. إن تركته فارغًا يُستخدم اسم المنتج.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={disabled || busy || clientError !== null} className="w-fit">
          {phase === "saving" ? "جارٍ الحفظ…" : busy ? "جارٍ الرفع…" : "رفع الصورة"}
        </Button>
        {busy && (
          <Button type="button" variant="outline" onClick={() => controller.current?.abort()}>
            إلغاء الرفع
          </Button>
        )}
      </div>
    </form>
  );
}
