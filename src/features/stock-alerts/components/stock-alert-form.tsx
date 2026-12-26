"use client";

import { BellRing, CheckCircle2 } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { requestStockAlert } from "../actions";
import { initialStockAlertState } from "../alerts";

/** "Notify me when it is back" — email required, phone optional, no account. */
export function StockAlertForm({ productId, productName }: { productId: string; productName: string }) {
  const [state, action, pending] = useActionState(requestStockAlert, initialStockAlertState);
  const done = state.status === "success" || state.status === "duplicate";

  return (
    <section
      id="stock-alert"
      aria-labelledby="stock-alert-title"
      className="scroll-mt-24 rounded-3xl border bg-card p-5 shadow-card"
    >
      <h2 id="stock-alert-title" className="flex items-center gap-2 font-black">
        <BellRing aria-hidden="true" className="size-5 text-primary" />
        نبّهني لما يرجع
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        «{productName}» مش متوفر دلوقتي. سيب إيميلك وهنبّعتلك رسالة تلقائية أول ما يرجع،
        من غير ما تسجّل حساب. رقم الموبايل اختياري لو حابب نكلّمك واتساب كمان.
      </p>
      {done ? (
        <p role="status" className="mt-3 flex items-center gap-2 font-bold text-primary">
          <CheckCircle2 aria-hidden="true" className="size-5" />
          {state.message}
        </p>
      ) : (
        <form action={action} className="mt-3 flex flex-col gap-3">
          <input type="hidden" name="productId" value={productId} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor="stock-alert-email">إيميلك</Label>
              <Input
                id="stock-alert-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                dir="ltr"
                placeholder="name@example.com"
                required
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="stock-alert-phone">رقم موبايلك (اختياري)</Label>
              <Input
                id="stock-alert-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                dir="ltr"
                placeholder="01xxxxxxxxx"
              />
            </div>
          </div>
          <Button type="submit" size="lg" disabled={pending} className="sm:w-fit">
            {pending ? "بنّسجّل…" : "نبّهني بالإيميل"}
          </Button>
        </form>
      )}
      {state.status === "error" && (
        <p role="alert" className="mt-2 text-sm font-bold text-destructive">
          {state.message}
        </p>
      )}
    </section>
  );
}
