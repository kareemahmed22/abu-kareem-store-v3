"use client";

import { Trash2, TriangleAlert } from "lucide-react";
import { Dialog } from "radix-ui";
import { useActionState, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import { type FormState, initialFormState } from "../types";

/**
 * Permanent deletion from wherever the product is listed or edited: a clear
 * delete button that opens a confirmation dialog naming the product. The
 * dialog's submit is the explicit confirmation the service requires
 * (`confirm=yes`); cancelling, Escape and clicking outside all close it
 * without touching anything. While the delete runs the dialog cannot be
 * closed, and if it fails the error shows inside it so the owner can retry.
 * On success the action redirects to the list with its success message.
 */
export function DeleteProductButton({
  action,
  productName,
  isPublished = false,
  triggerLabel = "حذف",
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  productName: string;
  isPublished?: boolean;
  triggerLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!pending) setOpen(next);
      }}
    >
      <Dialog.Trigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`حذف منتج «${productName}»`}
          className="border-destructive/70 text-destructive hover:border-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 aria-hidden="true" />
          {triggerLabel}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in" />
        <Dialog.Content
          // The safe choice gets the focus first, never the destructive one.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            cancelRef.current?.focus();
          }}
          className="bg-aurora-wash fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-3xl border bg-card p-6 text-card-foreground shadow-raised data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95"
        >
          <div aria-hidden="true" className="bg-signal-gold-line -mx-6 -mt-6 h-1 rounded-t-3xl" />
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-destructive/50 bg-destructive/10 text-destructive">
              <TriangleAlert aria-hidden="true" className="size-5" />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <Dialog.Title className="text-lg font-extrabold">حذف المنتج نهائيًا؟</Dialog.Title>
              <Dialog.Description className="text-sm text-muted-foreground">
                هيتمسح «<span className="font-bold break-words text-foreground">{productName}</span>» بصوره نهائيًا،
                ومش هتقدر ترجّعه.
                {isPublished && " المنتج منشور، فهيختفي من المتجر فورًا."}
              </Dialog.Description>
            </div>
          </div>

          {state.status === "error" && state.message && (
            <p role="alert" className="rounded-md border border-destructive p-3 text-sm font-bold text-destructive">
              {state.message}
            </p>
          )}

          <form action={formAction} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="confirm" value="yes" />
            <Button type="submit" variant="destructive" disabled={pending} className="flex-1">
              <Trash2 aria-hidden="true" />
              {pending ? "جارٍ الحذف…" : "احذف نهائيًا"}
            </Button>
            <Dialog.Close asChild>
              <Button ref={cancelRef} type="button" variant="secondary" disabled={pending} className="flex-1">
                إلغاء
              </Button>
            </Dialog.Close>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
