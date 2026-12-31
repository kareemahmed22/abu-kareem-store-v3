"use client";

import {
  ArrowRight,
  Check,
  MessageCircle,
  Monitor,
  Package,
  Radio,
  RotateCcw,
  SatelliteDish,
  SlidersHorizontal,
  Sparkles,
  Tv,
  WandSparkles,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";

import { PriceText } from "@/components/shared/price-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { shopWhatsappHref } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";

import { getCategoryLabel } from "../categories";
import {
  finderQuestions,
  recommendProducts,
  type FinderAnswers,
} from "../finder";
import { formatAvailability, formatPrice } from "../labels";
import type { Product } from "../types";
import { CompareToggle } from "./compare";

const optionIcons: Record<string, typeof Tv> = {
  receiver: Radio,
  screen: Tv,
  dish: SatelliteDish,
  "remote-accessory": SlidersHorizontal,
  "full-setup": Package,
  quality: Monitor,
  simple: Check,
  signal: SatelliteDish,
  multi: Tv,
};

type PartialAnswers = Partial<FinderAnswers>;

export function DeviceFinder({ products }: { products: readonly Product[] }) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<PartialAnswers>({});
  const [done, setDone] = useState(false);
  const [direction, setDirection] = useState(1);

  const total = finderQuestions.length;
  const question = finderQuestions[Math.min(step, total - 1)]!;

  const results = useMemo(
    () =>
      done && answers.need && answers.priority && answers.budget && answers.setup
        ? recommendProducts(products, answers as FinderAnswers)
        : [],
    [done, answers, products],
  );

  const choose = (value: string) => {
    const next = { ...answers, [question.id]: value } as PartialAnswers;
    setAnswers(next);
    setDirection(1);
    if (step + 1 >= total) {
      setDone(true);
    } else {
      setStep(step + 1);
    }
  };

  const back = () => {
    setDirection(-1);
    if (done) {
      setDone(false);
      setStep(total - 1);
    } else if (step > 0) {
      setStep(step - 1);
    }
  };

  const restart = () => {
    setAnswers({});
    setStep(0);
    setDone(false);
    setDirection(1);
  };

  const editAnswer = (index: number) => {
    setDirection(-1);
    setDone(false);
    setStep(index);
  };

  const progress = done ? 100 : ((step + (answers[question.id] ? 1 : 0)) / total) * 100;

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* Progress */}
      <div className="mb-5">
        <div className="mb-2 flex items-center justify-between text-sm font-extrabold">
          <span className="inline-flex items-center gap-1.5 text-primary">
            <WandSparkles aria-hidden="true" className="size-4" />
            {done ? "دي ترشيحاتنا ليك" : `سؤال ${step + 1} من ${total}`}
          </span>
          {(step > 0 || done) && (
            <button
              type="button"
              onClick={back}
              className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowRight aria-hidden="true" className="size-4" />
              رجوع
            </button>
          )}
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          aria-label="تقدم الأسئلة"
          className="h-2 overflow-hidden rounded-full bg-secondary"
        >
          <div
            className="h-full rounded-full bg-gradient-to-l from-signal to-amber-300 transition-[width] duration-500 motion-reduce:transition-none"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {!done ? (
        <div
          key={question.id}
          className={cn(
            "animate-in fade-in duration-300 motion-reduce:animate-none",
            direction > 0 ? "slide-in-from-left-4" : "slide-in-from-right-4",
          )}
        >
          <h2 className="text-2xl font-black sm:text-3xl">{question.title}</h2>
          <p className="mt-1 text-sm font-bold text-muted-foreground sm:text-base">{question.hint}</p>
          <div className="mt-5 grid gap-2.5 sm:grid-cols-2 sm:gap-3" role="group" aria-label={question.title}>
            {question.options.map((option) => {
              const Icon = optionIcons[option.value];
              const selected = answers[question.id] === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => choose(option.value)}
                  className={cn(
                    "card-glass flex min-h-16 items-center gap-3 rounded-2xl border p-4 text-start shadow-card transition-all duration-200 active:scale-[0.98] motion-reduce:transition-none",
                    selected
                      ? "border-signal bg-signal-soft shadow-signal"
                      : "hover:border-signal/60 hover:shadow-signal",
                  )}
                >
                  {Icon && (
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-signal/40 bg-gradient-to-br from-[#0b2a4a] to-[#04162e] text-signal">
                      <Icon aria-hidden="true" className="size-5" />
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block text-base font-black">{option.label}</span>
                    <span className="block text-[13px] font-bold text-muted-foreground">{option.hint}</span>
                  </span>
                  {selected && <Check aria-hidden="true" className="ms-auto size-5 shrink-0 text-primary" />}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="animate-in fade-in slide-in-from-bottom-3 duration-300 motion-reduce:animate-none">
          {/* Answer summary, each editable */}
          <div className="mb-5 flex flex-wrap gap-2" aria-label="إجاباتك">
            {finderQuestions.map((item, index) => {
              const value = answers[item.id];
              const label = item.options.find((option) => option.value === value)?.label;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => editAnswer(index)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-signal/40 bg-signal-soft px-3.5 text-sm font-extrabold transition-colors hover:border-signal"
                  aria-label={`تعديل إجابة: ${item.title}`}
                >
                  {label}
                  <SlidersHorizontal aria-hidden="true" className="size-3.5 text-primary" />
                </button>
              );
            })}
            <Button type="button" variant="ghost" className="min-h-11 px-3" onClick={restart}>
              <RotateCcw aria-hidden="true" className="size-4" />
              ابدأ الأسئلة من الأول
            </Button>
          </div>

          {results.length === 0 ? (
            <Card className="card-glass p-6 text-center">
              <p className="text-lg font-black">لسه مش لاقيين حاجة تناسبك</p>
              <p className="mt-1 text-sm font-bold text-muted-foreground">
                غيّر إجابة وجرّب تاني، أو كلمنا واتساب وهنرشّح لك بنفسنا.
              </p>
            </Card>
          ) : (
            <ol className="grid gap-3 sm:grid-cols-2 sm:gap-4">
              {results.map((entry, index) => {
                const { product } = entry;
                const [image] = product.images;
                const price = formatPrice(product.pricePiasters);
                const order = shopWhatsappHref(
                  `أهلًا محل أبو كريم، الموقع رشّح لي «${product.name}» (${price})، عاوز أعرف تفاصيله وسعره.`,
                );
                return (
                  <li
                    key={product.slug}
                    className="animate-in fade-in slide-in-from-bottom-3 duration-300 motion-reduce:animate-none"
                    style={{ animationDelay: `${index * 90}ms` }}
                  >
                    <Card className="card-glass card-lift flex h-full flex-col overflow-hidden">
                      <Link
                        href={`/products/${product.slug}`}
                        className="relative flex aspect-16/10 items-center justify-center bg-gradient-to-br from-secondary via-card to-signal-soft"
                        aria-label={`عرض تفاصيل: ${product.name}`}
                      >
                        {image && (
                          <Image
                            src={image.src}
                            alt={image.alt}
                            fill
                            unoptimized
                            sizes="(min-width: 640px) 40vw, 90vw"
                            className="object-contain p-3"
                          />
                        )}
                        <Badge className="absolute start-3 top-3 gap-1 bg-signal text-primary-foreground shadow-signal">
                          <Sparkles aria-hidden="true" className="size-3.5" />
                          تطابق {entry.match}٪
                        </Badge>
                        {index === 0 && (
                          <Badge variant="notice" className="absolute end-3 top-3 shadow-card">
                            أنسب اختيار ليك
                          </Badge>
                        )}
                      </Link>
                      <div className="flex flex-1 flex-col gap-1.5 p-4">
                        <p className="text-xs font-bold text-muted-foreground">
                          {getCategoryLabel(product.categoryId)} · {formatAvailability(product.availability)}
                        </p>
                        <h3 className="text-lg font-black leading-snug">
                          <Link href={`/products/${product.slug}`} className="hover:text-primary">
                            {product.name}
                          </Link>
                        </h3>
                        <p><PriceText className="text-xl font-black text-primary">{price}</PriceText></p>
                        {entry.reasons.length > 0 && (
                          <div className="mt-1 rounded-xl bg-signal-soft/70 p-3">
                            <p className="text-xs font-black text-primary">ليه مناسب ليك؟</p>
                            <ul className="mt-1 space-y-0.5 text-[13px] font-bold leading-relaxed">
                              {entry.reasons.map((reason) => (
                                <li key={reason} className="flex gap-1.5">
                                  <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-primary" />
                                  {reason}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        <div className="mt-auto flex gap-2 pt-3">
                          {order && (
                            <Button asChild variant="whatsapp" className="min-h-11 flex-1 px-3">
                              <a href={order} target="_blank" rel="noreferrer">
                                <MessageCircle aria-hidden="true" className="size-4" />
                                اطلبه واتساب
                              </a>
                            </Button>
                          )}
                          <CompareToggle
                            item={{ slug: product.slug, name: product.name, image: image?.src }}
                            withLabel
                          />
                        </div>
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ol>
          )}

          <p className="mt-5 text-center text-sm font-bold text-muted-foreground">
            الترشيحات مش عاجباك؟{" "}
            <Link href="/products" className="font-black text-primary underline-offset-4 hover:underline">
              شوف كل المنتجات
            </Link>{" "}
            أو قارن بين اللي يعجبك بنفسك.
          </p>
        </div>
      )}
    </div>
  );
}
