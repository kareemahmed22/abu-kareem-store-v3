"use client";

import { Eye, EyeOff, Trash2, TriangleAlert } from "lucide-react";
import { Dialog } from "radix-ui";
import { useActionState, useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";

import { type TechnicianFormState, initialTechnicianFormState } from "../types";

type Action = (previous: TechnicianFormState, formData: FormData) => Promise<TechnicianFormState>;

/**
 * One elegant confirmation dialog in the site's identity, shared by the
 * technician row actions: a clear trigger, the technician named in the
 * warning, and confirm/cancel. Cancelling, Escape and clicking outside all
 * close it without touching anything; while the action runs it cannot be
 * closed, and a failure shows inside it so the owner can retry.
 */
function ConfirmDialog({
  action,
  trigger,
  triggerLabel,
  triggerClassName,
  title,
  description,
  confirmLabel,
  pendingLabel,
  confirmVariant = "default",
  hiddenFields,
}: {
  action: Action;
  trigger: ReactNode;
  triggerLabel: string;
  triggerClassName?: string;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  pendingLabel: string;
  confirmVariant?: "default" | "destructive";
  hiddenFields?: Record<string, string>;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, initialTechnicianFormState);
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!pending) setOpen(next);
      }}
    >
      <Dialog.Trigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label={triggerLabel} className={triggerClassName}>
          {trigger}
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
            <span
              className={
                confirmVariant === "destructive"
                  ? "flex size-11 shrink-0 items-center justify-center rounded-full border border-destructive/50 bg-destructive/10 text-destructive"
                  : "flex size-11 shrink-0 items-center justify-center rounded-full border border-signal/40 bg-signal-soft text-signal"
              }
            >
              <TriangleAlert aria-hidden="true" className="size-5" />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <Dialog.Title className="text-lg font-extrabold">{title}</Dialog.Title>
              <Dialog.Description className="text-sm text-muted-foreground">{description}</Dialog.Description>
            </div>
          </div>

          {state.status === "error" && state.message && (
            <p role="alert" className="rounded-md border border-destructive p-3 text-sm font-bold text-destructive">
              {state.message}
            </p>
          )}

          <form action={formAction} className="flex flex-wrap items-center gap-2">
            {Object.entries(hiddenFields ?? {}).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            <Button type="submit" variant={confirmVariant} disabled={pending} className="flex-1">
              {pending ? pendingLabel : confirmLabel}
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

const name = (technicianName: string) => (
  <span className="font-bold break-words text-foreground">«{technicianName}»</span>
);

/**
 * Hide a published technician from the directory, or show a hidden one again.
 * `compact` shortens the trigger for the public card's admin bar (the
 * aria-label stays explicit); `returnTo` is carried in the form so the
 * action can land back on the page the manager acted from.
 */
export function TechnicianVisibilityButton({
  action,
  technicianName,
  isPublished,
  isActive,
  compact = false,
  returnTo,
  triggerClassName,
}: {
  action: Action;
  technicianName: string;
  isPublished: boolean;
  isActive: boolean;
  compact?: boolean;
  returnTo?: string;
  triggerClassName?: string;
}) {
  const hiddenFields = returnTo ? { returnTo } : undefined;
  if (!isPublished) {
    return (
      <ConfirmDialog
        action={action}
        trigger={
          <>
            <Eye aria-hidden="true" />
            {compact ? "إظهار" : "إظهار في العرض"}
          </>
        }
        triggerLabel={`إظهار فني «${technicianName}» في العرض`}
        triggerClassName={triggerClassName}
        title="إظهار الفني في العرض؟"
        description={
          <>
            هيظهر {name(technicianName)} في دليل الفنيين
            {isActive ? " فورًا." : " لما يتفعّل كمان، لأنه معطّل دلوقتي."}
          </>
        }
        confirmLabel="إظهار"
        pendingLabel="جارٍ الإظهار…"
        hiddenFields={hiddenFields}
      />
    );
  }
  return (
    <ConfirmDialog
      action={action}
      trigger={
        <>
          <EyeOff aria-hidden="true" />
          {compact ? "إخفاء" : "إخفاء من العرض"}
        </>
      }
      triggerLabel={`إخفاء فني «${technicianName}» من العرض`}
      triggerClassName={triggerClassName}
      title="إخفاء الفني من العرض؟"
      description={
        <>
          هيختفي {name(technicianName)} من دليل الفنيين فورًا، بس بياناته هتفضل محفوظة وتقدر تظهره تاني في أي وقت.
        </>
      }
      confirmLabel="إخفاء من العرض"
      pendingLabel="جارٍ الإخفاء…"
      hiddenFields={hiddenFields}
    />
  );
}

/** Permanent deletion from the list or the edit page, published or draft. */
export function DeleteTechnicianButton({
  action,
  technicianName,
  isPublished,
  triggerLabel = "حذف",
  returnTo,
  triggerClassName,
}: {
  action: Action;
  technicianName: string;
  isPublished: boolean;
  triggerLabel?: string;
  returnTo?: string;
  triggerClassName?: string;
}) {
  return (
    <ConfirmDialog
      action={action}
      trigger={
        <>
          <Trash2 aria-hidden="true" />
          {triggerLabel}
        </>
      }
      triggerLabel={`حذف فني «${technicianName}»`}
      triggerClassName={`border-destructive/70 text-destructive hover:border-destructive hover:bg-destructive/10 hover:text-destructive ${triggerClassName ?? ""}`}
      title="حذف الفني نهائيًا؟"
      description={
        <>
          هيتمسح {name(technicianName)} بصورته نهائيًا، ومش هتقدر ترجّعه.
          {isPublished && " الفني منشور، فهيختفي من دليل الفنيين فورًا."}
          {" "}لو عاوز تخفيه بس من غير ما يتمسح، استخدم «إخفاء من العرض».
        </>
      }
      confirmLabel="احذف نهائيًا"
      pendingLabel="جارٍ الحذف…"
      confirmVariant="destructive"
      hiddenFields={{ confirm: "yes", ...(returnTo ? { returnTo } : {}) }}
    />
  );
}
