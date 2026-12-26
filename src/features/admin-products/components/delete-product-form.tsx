"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

import { type FormState, initialFormState } from "../types";

/** Permanent deletion: drafts only, and only after an explicit confirmation. */
export function DeleteProductForm({
  action,
  productName,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  productName: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      {state.status === "error" && state.message && (
        <p role="alert" className="text-sm font-bold text-destructive">
          {state.message}
        </p>
      )}
      <div className="flex items-start gap-2">
        <input
          id="confirm-delete"
          name="confirm"
          type="checkbox"
          value="yes"
          disabled={pending}
          className="mt-1 size-5 shrink-0"
        />
        <Label htmlFor="confirm-delete" className="font-normal">
          أفهم أن حذف «{productName}» نهائي، ويحذف صوره، ولا يمكن التراجع عنه.
        </Label>
      </div>
      <Button
        type="submit"
        variant="outline"
        disabled={pending}
        className="w-fit border-destructive text-destructive hover:bg-destructive hover:text-white"
      >
        {pending ? "جارٍ الحذف…" : "حذف المنتج نهائيًا"}
      </Button>
    </form>
  );
}
