"use client";

import { ArrowDown, ArrowUp, ImageOff, Star, Trash2 } from "lucide-react";
import Image from "next/image";
import { useActionState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { imageMessages, MAX_IMAGES_PER_PRODUCT } from "@/features/products/image-rules";
import { formatNumber } from "@/lib/utils/format";

import type { UploadTicket } from "../service";
import { type AdminImage, type ImageState, initialImageState } from "../types";
import { ImageUploader } from "./image-uploader";

type ImageAction = (previous: ImageState, formData: FormData) => Promise<ImageState>;

type Props = {
  productName: string;
  images: AdminImage[];
  /** Edits to existing pictures (description, main, order, delete). */
  action: ImageAction;
  /** The three steps of adding a picture (see `ImageUploader`). */
  upload: {
    request: (input: { mime: string; size: number }) => Promise<UploadTicket>;
    finalize: (input: { path: string; alt: string }) => Promise<ImageState>;
    abandon: (input: { path: string }) => Promise<unknown>;
  };
};

export function ImageManager({ productName, images, action, upload }: Props) {
  const [state, formAction, busy] = useActionState(action, initialImageState);
  const full = images.length >= MAX_IMAGES_PER_PRODUCT;

  return (
    <div className="flex flex-col gap-6">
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

      {images.length === 0 ? (
        <p className="rounded-md border border-dashed border-input p-6 text-center text-muted-foreground">
          لا توجد صور لهذا المنتج بعد. أول صورة ترفعها تصبح الصورة الرئيسية.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {images.map((image, index) => (
            <li key={image.id}>
              <Card className="p-3">
                <form action={formAction} className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <input type="hidden" name="imageId" value={image.id} />
                  <div className="relative flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                    {image.url ? (
                      <Image src={image.url} alt={image.alt} fill unoptimized className="object-contain p-1" />
                    ) : (
                      <span className="flex flex-col items-center gap-1 text-xs text-muted-foreground">
                        <ImageOff aria-hidden="true" className="size-6" />
                        غير متاحة
                      </span>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {index === 0 && <Badge variant="success">الصورة الرئيسية</Badge>}
                      <span className="text-sm text-muted-foreground">الترتيب {formatNumber(index + 1)}</span>
                    </div>
                    {/* The first button is the one Enter presses, so it saves the text. */}
                    <div className="flex gap-2">
                      <Input
                        name="alt"
                        defaultValue={image.alt}
                        maxLength={300}
                        aria-label="وصف الصورة"
                        disabled={busy}
                      />
                      <Button type="submit" name="intent" value="alt" variant="secondary" disabled={busy}>
                        حفظ الوصف
                      </Button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {index > 0 && (
                        <Button type="submit" name="intent" value="primary" variant="outline" size="sm" disabled={busy}>
                          <Star aria-hidden="true" />
                          اجعلها الرئيسية
                        </Button>
                      )}
                      <Button
                        type="submit"
                        name="intent"
                        value="up"
                        variant="outline"
                        size="sm"
                        disabled={busy || index === 0}
                        aria-label="تقديم الصورة"
                      >
                        <ArrowUp aria-hidden="true" />
                        تقديم
                      </Button>
                      <Button
                        type="submit"
                        name="intent"
                        value="down"
                        variant="outline"
                        size="sm"
                        disabled={busy || index === images.length - 1}
                        aria-label="تأخير الصورة"
                      >
                        <ArrowDown aria-hidden="true" />
                        تأخير
                      </Button>
                      <Button
                        type="submit"
                        name="intent"
                        value="delete"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={(event) => {
                          if (!window.confirm("حذف هذه الصورة نهائيًا؟")) event.preventDefault();
                        }}
                        className="border-destructive text-destructive hover:bg-destructive hover:text-white"
                      >
                        <Trash2 aria-hidden="true" />
                        حذف
                      </Button>
                    </div>
                  </div>
                </form>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {full ? (
        <p className="rounded-md border border-input bg-muted p-3 text-sm">{imageMessages.limit}</p>
      ) : (
        <ImageUploader productName={productName} disabled={busy} {...upload} />
      )}
    </div>
  );
}
