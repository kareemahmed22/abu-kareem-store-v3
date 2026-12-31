"use client";

import { MessageCircle, Minus, Phone, Plus } from "lucide-react";
import { useState } from "react";

import { PriceText } from "@/components/shared/price-text";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatNumber } from "@/lib/utils/format";
import { shopPhoneHref, shopWhatsappHref } from "@/lib/whatsapp";

import { formatPrice } from "../labels";
import { clampQuantity, MAX_QUANTITY, MIN_QUANTITY } from "../quantity";

type OrderControlsProps = {
  productName: string;
  pricePiasters: number | null;
};

/** Quantity picker that hands the order to the shop on WhatsApp. */
export function OrderControls({ productName, pricePiasters }: OrderControlsProps) {
  const [quantity, setQuantity] = useState(MIN_QUANTITY);
  const total = pricePiasters === null ? null : (pricePiasters * quantity) / 100;
  const message =
    total === null
      ? `أهلًا محل أبو كريم، عاوز أطلب «${productName}» — الكمية: ${formatNumber(quantity)}.`
      : `أهلًا محل أبو كريم، عاوز أطلب «${productName}» — السعر: ${formatPrice(pricePiasters)} — الكمية: ${formatNumber(quantity)} — الإجمالي: ${formatCurrency(total)}.`;
  const order = shopWhatsappHref(message);
  const call = shopPhoneHref();

  return (
    <div className="flex flex-col gap-4 rounded-3xl border bg-card p-5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="الكمية" className="flex items-center gap-1 rounded-full border bg-background p-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setQuantity((value) => clampQuantity(value - 1))}
            disabled={quantity <= MIN_QUANTITY}
            aria-label="تقليل الكمية"
          >
            <Minus aria-hidden="true" />
          </Button>
          <output aria-live="polite" className="min-w-12 text-center text-lg font-black">
            {formatNumber(quantity)}
          </output>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setQuantity((value) => clampQuantity(value + 1))}
            disabled={quantity >= MAX_QUANTITY}
            aria-label="زيادة الكمية"
          >
            <Plus aria-hidden="true" />
          </Button>
        </div>
        {total !== null && (
          <p className="text-lg">
            الإجمالي:{" "}
            <PriceText className="text-2xl font-black text-primary">{formatCurrency(total)}</PriceText>
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        {order && (
          <Button asChild size="lg" variant="whatsapp" className="flex-1">
            <a href={order} target="_blank" rel="noreferrer">
              <MessageCircle aria-hidden="true" />
              اطلب على واتساب
            </a>
          </Button>
        )}
        {call && (
          <Button asChild size="lg" variant="outline" className="flex-1">
            <a href={call}>
              <Phone aria-hidden="true" />
              اتصل بالمحل
            </a>
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        دوس «اطلب على واتساب» وهتتفتح لك رسالة جاهزة باسم المنتج والكمية. ابعتها وهنكمّل معاك على طول.
      </p>
    </div>
  );
}
