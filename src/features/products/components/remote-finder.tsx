"use client";

import {
  ArrowRight,
  Check,
  HelpCircle,
  MessageCircle,
  Radio,
  RotateCcw,
  Sparkles,
  Tv,
  Unplug,
  SearchX,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";

import { PriceText } from "@/components/shared/price-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { shopWhatsappHref } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";

import { formatAvailability, formatPrice } from "../labels";
import {
  brandsFor,
  recommendRemotes,
  remoteOrderMessage,
  remoteUnknownBrandMessage,
  type RemoteCondition,
  type RemoteDeviceType,
  type RemoteFinderAnswers,
} from "../remote-finder";
import type { Product } from "../types";

const totalSteps = 3;

export function RemoteFinder({ products }: { products: readonly Product[] }) {
  const [step, setStep] = useState(0);
  const [deviceType, setDeviceType] = useState<RemoteDeviceType | null>(null);
  const [brandId, setBrandId] = useState<string | null>(null);
  const [model, setModel] = useState("");
  const [condition, setCondition] = useState<RemoteCondition>("lost");
  const [done, setDone] = useState(false);

  const answers = useMemo<RemoteFinderAnswers | null>(
    () => (deviceType && brandId ? { deviceType, brandId, model, condition } : null),
    [deviceType, brandId, model, condition],
  );

  const results = useMemo(
    () => (done && answers ? recommendRemotes(products, answers) : []),
    [done, answers, products],
  );

  const chooseDevice = (value: RemoteDeviceType) => {
    setDeviceType(value);
    setBrandId(null);
    setStep(1);
  };

  const chooseBrand = (value: string) => {
    setBrandId(value);
    setStep(2);
  };

  const back = () => {
    if (done) {
      setDone(false);
      setStep(2);
    } else if (step > 0) {
      setStep(step - 1);
    }
  };

  const restart = () => {
    setDeviceType(null);
    setBrandId(null);
    setModel("");
    setCondition("lost");
    setStep(0);
    setDone(false);
  };

  const progress = done ? 100 : ((step + 1) / totalSteps) * 100;
  const unknownBrandHref =
    answers && brandId === "other" ? shopWhatsappHref(remoteUnknownBrandMessage(answers)) : null;

  const optionClass = (selected: boolean) =>
    cn(
      "card-glass flex min-h-16 items-center gap-3 rounded-2xl border p-4 text-start shadow-card transition-all duration-200 active:scale-[0.98] motion-reduce:transition-none",
      selected ? "border-signal bg-signal-soft shadow-signal" : "hover:border-signal/60 hover:shadow-signal",
    );

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="mb-5">
        <div className="mb-2 flex items-center justify-between text-sm font-extrabold">
          <span className="inline-flex items-center gap-1.5 text-primary">
            <Sparkles aria-hidden="true" className="size-4" />
            {done ? "دي الريموتات اللي غالبًا تناسب جهازك" : `خطوة ${step + 1} من ${totalSteps}`}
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
          aria-label="تقدم الخطوات"
          className="h-2 overflow-hidden rounded-full bg-secondary"
        >
          <div
            className="h-full rounded-full bg-gradient-to-l from-signal to-amber-300 transition-[width] duration-500 motion-reduce:transition-none"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {!done && step === 0 && (
        <div className="animate-in fade-in duration-300 motion-reduce:animate-none">
          <h2 className="text-2xl font-black sm:text-3xl">الريموت لجهاز إيه؟</h2>
          <p className="mt-1 text-sm font-bold text-muted-foreground sm:text-base">
            اختار نوع الجهاز وهنرشّح لك الريموت المتوافق.
          </p>
          <div className="mt-5 grid gap-2.5 sm:grid-cols-2 sm:gap-3" role="group" aria-label="نوع الجهاز">
            {(
              [
                { value: "tv", label: "شاشة", hint: "ريموت بديل لشاشتك", icon: Tv },
                { value: "receiver", label: "رسيفر", hint: "ريموت بديل للرسيفر", icon: Radio },
              ] as const
            ).map(({ value, label, hint, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={deviceType === value}
                onClick={() => chooseDevice(value)}
                className={optionClass(deviceType === value)}
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-signal/40 bg-gradient-to-br from-[#0b2a4a] to-[#04162e] text-signal">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <span>
                  <span className="block text-base font-black">{label}</span>
                  <span className="block text-[13px] font-bold text-muted-foreground">{hint}</span>
                </span>
                {deviceType === value && (
                  <Check aria-hidden="true" className="ms-auto size-5 shrink-0 text-primary" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {!done && step === 1 && deviceType && (
        <div className="animate-in fade-in duration-300 motion-reduce:animate-none">
          <h2 className="text-2xl font-black sm:text-3xl">
            ماركة {deviceType === "tv" ? "الشاشة" : "الرسيفر"} إيه؟
          </h2>
          <p className="mt-1 text-sm font-bold text-muted-foreground sm:text-base">
            اختار الماركة المكتوبة على الجهاز.
          </p>
          <div
            className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3"
            role="group"
            aria-label="الماركة"
          >
            {brandsFor(deviceType).map((brand) => (
              <button
                key={brand.id}
                type="button"
                aria-pressed={brandId === brand.id}
                onClick={() => chooseBrand(brand.id)}
                className={cn(optionClass(brandId === brand.id), "min-h-14 justify-center text-center")}
              >
                <span className="text-base font-black">{brand.label}</span>
              </button>
            ))}
            <button
              type="button"
              aria-pressed={brandId === "other"}
              onClick={() => chooseBrand("other")}
              className={cn(optionClass(brandId === "other"), "min-h-14 justify-center text-center")}
            >
              <HelpCircle aria-hidden="true" className="size-5 shrink-0 text-primary" />
              <span className="text-base font-black">ماركة تانية</span>
            </button>
          </div>
        </div>
      )}

      {!done && step === 2 && (
        <div className="animate-in fade-in duration-300 motion-reduce:animate-none">
          <h2 className="text-2xl font-black sm:text-3xl">الموديل إيه؟</h2>
          <p className="mt-1 text-sm font-bold text-muted-foreground sm:text-base">
            اختياري، بس بيفرق في التأكد من التوافق. هتلاقيه مكتوب ورا الجهاز.
          </p>
          <div className="mt-5 flex flex-col gap-1.5">
            <Label htmlFor="remote-model">الموديل (اختياري)</Label>
            <Input
              id="remote-model"
              value={model}
              onChange={(event) => setModel(event.target.value)}
              placeholder="مثال: UA43T5300"
              autoComplete="off"
              dir="auto"
            />
          </div>
          <p className="mt-6 text-base font-black">الريموت الأصلي ماله؟</p>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 sm:gap-3" role="group" aria-label="حالة الريموت الأصلي">
            {(
              [
                { value: "lost", label: "ضاع", hint: "عاوز بديل يشتغل على طول", icon: SearchX },
                { value: "broken", label: "عطلان", hint: "موجود بس مش شغال", icon: Unplug },
              ] as const
            ).map(({ value, label, hint, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={condition === value}
                onClick={() => setCondition(value)}
                className={optionClass(condition === value)}
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-signal/40 bg-gradient-to-br from-[#0b2a4a] to-[#04162e] text-signal">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <span>
                  <span className="block text-base font-black">{label}</span>
                  <span className="block text-[13px] font-bold text-muted-foreground">{hint}</span>
                </span>
                {condition === value && (
                  <Check aria-hidden="true" className="ms-auto size-5 shrink-0 text-primary" />
                )}
              </button>
            ))}
          </div>
          <Button type="button" variant="signal" className="mt-6 min-h-12 w-full" onClick={() => setDone(true)}>
            <Sparkles aria-hidden="true" className="size-5" />
            شوف الريموت المناسب
          </Button>
        </div>
      )}

      {done && answers && (
        <div className="animate-in fade-in slide-in-from-bottom-3 duration-300 motion-reduce:animate-none">
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <Badge variant="notice" className="min-h-8 px-3 text-sm">
              {answers.deviceType === "tv" ? "شاشة" : "رسيفر"}
              {brandId !== "other"
                ? ` ${brandsFor(answers.deviceType).find((brand) => brand.id === brandId)?.label ?? ""}`
                : ""}
              {model.trim() ? ` · موديل ${model.trim()}` : ""}
            </Badge>
            <Button type="button" variant="ghost" className="min-h-11 px-3" onClick={restart}>
              <RotateCcw aria-hidden="true" className="size-4" />
              ابدأ من الأول
            </Button>
          </div>

          {results.length === 0 ? (
            <Card className="card-glass p-6 text-center">
              <p className="text-lg font-black">لسه مش لاقيين ريموت مناسب في الكتالوج</p>
              <p className="mt-1 text-sm font-bold text-muted-foreground">
                كلمنا واتساب بالموديل وهنقولك البديل المتوافق.
              </p>
            </Card>
          ) : (
            <ol className="grid gap-3 sm:grid-cols-2 sm:gap-4">
              {results.map((entry, index) => {
                const { product } = entry;
                const [image] = product.images;
                const order = shopWhatsappHref(remoteOrderMessage(product.name, answers));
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
                        {index === 0 && (
                          <Badge className="absolute start-3 top-3 gap-1 bg-signal text-primary-foreground shadow-signal">
                            <Sparkles aria-hidden="true" className="size-3.5" />
                            أنسب اختيار ليك
                          </Badge>
                        )}
                      </Link>
                      <div className="flex flex-1 flex-col gap-1.5 p-4">
                        <p className="text-xs font-bold text-muted-foreground">
                          {formatAvailability(product.availability)}
                        </p>
                        <h3 className="text-lg font-black leading-snug">
                          <Link href={`/products/${product.slug}`} className="hover:text-primary">
                            {product.name}
                          </Link>
                        </h3>
                        <p><PriceText className="text-xl font-black text-primary">{formatPrice(product.pricePiasters)}</PriceText></p>
                        <div className="mt-1 rounded-xl bg-signal-soft/70 p-3">
                          <p className="text-xs font-black text-primary">ليه غالبًا متوافق؟</p>
                          <ul className="mt-1 space-y-0.5 text-[13px] font-bold leading-relaxed">
                            {entry.reasons.map((reason) => (
                              <li key={reason} className="flex gap-1.5">
                                <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-primary" />
                                {reason}
                              </li>
                            ))}
                          </ul>
                        </div>
                        {order && (
                          <Button asChild variant="whatsapp" className="mt-auto min-h-11 px-3">
                            <a href={order} target="_blank" rel="noreferrer">
                              <MessageCircle aria-hidden="true" className="size-4" />
                              اطلبه واتساب
                            </a>
                          </Button>
                        )}
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ol>
          )}

          <div className="mt-6 rounded-2xl border border-signal/40 bg-signal-soft/60 p-4 text-center">
            <p className="font-black">مش لاقي ماركتك أو مش متأكد من الموديل؟</p>
            <p className="mt-1 text-sm font-bold text-muted-foreground">
              ابعتلنا صورة الريموت القديم أو موديل الجهاز واتساب، وهنأكد لك التوافق قبل ما تشتري.
            </p>
            {unknownBrandHref && (
              <Button asChild variant="whatsapp" className="mt-3 min-h-11">
                <a href={unknownBrandHref} target="_blank" rel="noreferrer">
                  <MessageCircle aria-hidden="true" className="size-4" />
                  كلمنا واتساب
                </a>
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
