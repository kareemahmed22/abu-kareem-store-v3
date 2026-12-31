"use client";

import { MessageCircle, Plus, Scale, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";

import { PriceText } from "@/components/shared/price-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { shopWhatsappHref } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";

import { getCategoryLabel } from "../categories";
import { MAX_COMPARE, MIN_COMPARE, specLabels } from "../compare";
import { availabilityTone, formatAvailability, formatPrice } from "../labels";
import type { Product } from "../types";
import { useCompare } from "./compare";

export function CompareView({ products }: { products: Product[] }) {
  const { list, remove, clear, add } = useCompare();
  const [adding, setAdding] = useState("");
  const chosen = useMemo(
    () =>
      list
        .map((item) => products.find((product) => product.slug === item.slug))
        .filter((product): product is Product => Boolean(product)),
    [list, products],
  );
  const remaining = products.filter((product) => !list.some((item) => item.slug === product.slug));

  if (chosen.length < MIN_COMPARE) {
    return (
      <div className="card-glass mx-auto max-w-xl rounded-3xl p-6 text-center sm:p-10">
        <Scale aria-hidden="true" className="mx-auto size-12 text-primary" />
        <h2 className="mt-4 text-2xl font-black">اختار منتجين على الأقل عشان تقارن</h2>
        <p className="mt-2 text-muted-foreground">
          من صفحة المنتجات دوس علامة الميزان على كل منتج يعجبك، وارجع هنا تشوفهم جنب بعض.
        </p>
        {chosen.length === 1 && <p className="mt-3 font-black">اخترت «{chosen[0]?.name}»، فاضل منتج واحد كمان.</p>}
        <Button asChild className="mt-6 min-h-11 px-6">
          <Link href="/products">شوف المنتجات</Link>
        </Button>
      </div>
    );
  }

  const labels = specLabels(chosen);
  const differs = (values: string[]) => new Set(values).size > 1;
  const row = (label: string, values: string[], render?: (value: string, product: Product) => React.ReactNode) => (
    <tr key={label} className={cn(differs(values) && "bg-signal-soft/40")}>
      <th scope="row" className="sticky start-0 z-10 min-w-28 bg-card p-3 text-start align-top font-black shadow-[-1px_0_0_var(--border)]">
        {label}
      </th>
      {chosen.map((product, index) => (
        <td key={product.slug} className="min-w-44 p-3 align-top sm:min-w-52">
          {render ? render(values[index] ?? "—", product) : values[index]}
        </td>
      ))}
    </tr>
  );
  const listCell = (items?: string[]) =>
    items?.length ? (
      <ul className="list-disc space-y-1 ps-5">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    ) : (
      "—"
    );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {chosen.length < MAX_COMPARE && (
          <>
            <label className="sr-only" htmlFor="compare-add">إضافة منتج للمقارنة</label>
            <select
              id="compare-add"
              value={adding}
              onChange={(event) => setAdding(event.target.value)}
              className="min-h-11 rounded-xl border border-border bg-card px-3 font-bold"
            >
              <option value="">ضيف منتج تاني للمقارنة…</option>
              {remaining.map((product) => (
                <option key={product.slug} value={product.slug}>{product.name}</option>
              ))}
            </select>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={!adding}
              onClick={() => {
                const product = products.find((entry) => entry.slug === adding);
                if (product) add({ slug: product.slug, name: product.name, image: product.images[0]?.src });
                setAdding("");
              }}
            >
              <Plus aria-hidden="true" className="size-5" /> ضيفه
            </Button>
          </>
        )}
        <Button type="button" variant="ghost" className="min-h-11" onClick={clear}>
          ابدأ من جديد
        </Button>
      </div>

      <div className="card-glass overflow-x-auto rounded-3xl">
        <table className="w-full border-collapse text-sm sm:text-base">
          <caption className="sr-only">مقارنة بين {chosen.map((product) => product.name).join(" و")}</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky start-0 z-10 min-w-28 bg-card p-3 shadow-[-1px_0_0_var(--border)]">
                <span className="sr-only">وجه المقارنة</span>
              </th>
              {chosen.map((product) => (
                <th key={product.slug} scope="col" className="min-w-44 p-3 align-top sm:min-w-52">
                  <div className="relative mx-auto aspect-4/3 max-w-44 overflow-hidden rounded-2xl bg-gradient-to-br from-secondary via-card to-signal-soft">
                    {product.images[0] && (
                      <Image src={product.images[0].src} alt={product.images[0].alt} fill unoptimized sizes="176px" className="object-contain p-2" />
                    )}
                  </div>
                  <Link href={`/products/${product.slug}`} className="mt-2 block font-black hover:text-primary">
                    {product.name}
                  </Link>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="mt-1 min-h-11 text-destructive"
                    onClick={() => remove(product.slug)}
                  >
                    <X aria-hidden="true" className="size-4" /> إزالة
                  </Button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="[&_td]:border-t [&_th]:border-t [&_td]:border-border [&_th]:border-border">
            {row("السعر", chosen.map((product) => formatPrice(product.pricePiasters)), (value) => (
              <PriceText className="text-lg font-black text-primary">{value}</PriceText>
            ))}
            {row("التوفر", chosen.map((product) => formatAvailability(product.availability)), (value, product) => (
              <Badge variant={availabilityTone(product.availability)}>{value}</Badge>
            ))}
            {row("القسم", chosen.map((product) => getCategoryLabel(product.categoryId)))}
            {labels.map((label) =>
              row(label, chosen.map((product) => product.specs?.find((spec) => spec.label === label)?.value ?? "—")),
            )}
            <tr className={cn(differs(chosen.map((product) => (product.pros ?? []).join("|"))) && "bg-signal-soft/40")}>
              <th scope="row" className="sticky start-0 z-10 min-w-28 bg-card p-3 text-start align-top font-black shadow-[-1px_0_0_var(--border)]">إيه الحلو فيه؟</th>
              {chosen.map((product) => (
                <td key={product.slug} className="min-w-44 p-3 align-top sm:min-w-52">{listCell(product.pros)}</td>
              ))}
            </tr>
            <tr className={cn(differs(chosen.map((product) => (product.cons ?? []).join("|"))) && "bg-signal-soft/40")}>
              <th scope="row" className="sticky start-0 z-10 min-w-28 bg-card p-3 text-start align-top font-black shadow-[-1px_0_0_var(--border)]">خد بالك من</th>
              {chosen.map((product) => (
                <td key={product.slug} className="min-w-44 p-3 align-top sm:min-w-52">{listCell(product.cons)}</td>
              ))}
            </tr>
            {row("الوصف", chosen.map((product) => product.description ?? "—"))}
            <tr>
              <th scope="row" className="sticky start-0 z-10 min-w-28 bg-card p-3 text-start align-top font-black shadow-[-1px_0_0_var(--border)]">عجبك؟ اطلبه</th>
              {chosen.map((product) => {
                const order = shopWhatsappHref(
                  `أهلًا محل أبو كريم، قارنت بين الأجهزة وعاوز أطلب «${product.name}» (${formatPrice(product.pricePiasters)}).`,
                );
                return (
                  <td key={product.slug} className="min-w-44 p-3 align-top sm:min-w-52">
                    {order && (
                      <Button asChild variant="whatsapp" className="min-h-11 w-full px-3">
                        <a href={order} target="_blank" rel="noreferrer">
                          <MessageCircle aria-hidden="true" className="size-5" /> اطلب على واتساب
                        </a>
                      </Button>
                    )}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">الصفوف اللي لونها مختلف هي اللي فيها فرق بين الأجهزة.</p>
    </div>
  );
}
