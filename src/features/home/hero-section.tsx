import { MapPin, MessageCircle, Phone, ShieldCheck, Truck, Wrench } from "lucide-react";
import Link from "next/link";

import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { businessDetails } from "@/config/business";
import { shopPhoneHref, shopWhatsappHref } from "@/lib/whatsapp";

import { HeroVisual } from "./hero-visual";

const assurances = [
  { icon: Wrench, label: "تركيب وصيانة", detail: "أطباق ورسيفرات" },
  { icon: ShieldCheck, label: "من المحل نفسه", detail: "بيع وتركيب وصيانة" },
  { icon: Truck, label: "فني لحد عندك", detail: "لتركيب وصيانة في البيت" },
];

/**
 * Cinematic home hero: the owner's green/gold banner is the star, lit by
 * the blue signal sky. Mobile stacks headline, actions, banner, then a
 * glass assurance bar; desktop splits text and banner with the bar
 * spanning both. Gold accents echo the banner without fighting the blue.
 */
export function HeroSection() {
  const chat = shopWhatsappHref("أهلًا محل أبو كريم، محتاج خدمة أو منتج.");
  const call = shopPhoneHref();

  return (
    <section
      aria-labelledby="hero-title"
      className="theme-dark bg-signal-arcs relative overflow-hidden text-foreground"
    >
      {/* Cinematic sky: stars, aurora, gold bloom behind the banner. */}
      <div aria-hidden="true" className="bg-stars animate-arc-pulse pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 start-1/4 size-80 rounded-full bg-[radial-gradient(closest-side,rgb(34_211_238/0.28),transparent)] sm:size-96"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 end-0 size-[24rem] rounded-full bg-[radial-gradient(closest-side,rgb(37_99_235/0.32),transparent)] sm:size-[28rem]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute end-[6%] top-1/3 hidden size-72 rounded-full bg-[radial-gradient(closest-side,rgb(251_191_36/0.18),transparent)] lg:block"
      />
      <div aria-hidden="true" className="pointer-events-none absolute end-[12%] top-16 hidden sm:block">
        <span className="animate-signal-ring absolute size-40 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-cyan-300/50" />
        <span className="animate-signal-ring absolute size-40 -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-300/40 [animation-delay:1.2s]" />
        <span className="animate-signal-ring absolute size-40 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-300/30 [animation-delay:2.4s]" />
        <span className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-200 shadow-signal" />
      </div>

      <Container className="relative pb-10 pt-9 sm:pb-14 sm:pt-14 lg:pb-16 lg:pt-20">
        <div className="grid items-center gap-8 lg:grid-cols-[1fr_1.15fr] lg:gap-12">
          <div className="flex flex-col items-start gap-4 sm:gap-6">
            {businessDetails.address && (
              <p className="animate-rise inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-300/10 px-3 py-1 text-xs font-extrabold text-amber-200 backdrop-blur sm:px-4 sm:py-1.5 sm:text-sm">
                <MapPin aria-hidden="true" className="size-3.5 shrink-0 sm:size-4" />
                {businessDetails.address}
              </p>
            )}
            <h1
              id="hero-title"
              className="animate-rise text-balance [animation-delay:120ms] max-sm:text-[2.1rem] max-sm:font-black max-sm:leading-[1.3] sm:text-display"
            >
              <span className="text-signal-gradient">رسيفرات وأطباق دش وشاشات</span>
              <br />
              بيع وتركيب <span className="text-gold-gradient">وصيانة</span>
            </h1>
            <p className="animate-rise max-w-xl text-base leading-relaxed text-muted-foreground [animation-delay:240ms] sm:text-lg">
              صورة أوضح وإشارة ثابتة من غير لف كتير. اختار اللي يناسبك
              وكلمنا واتساب، ونقولك على السعر والمتاح.
            </p>
            <div className="animate-rise grid w-full grid-cols-2 gap-2.5 [animation-delay:360ms] sm:flex sm:w-auto sm:flex-wrap sm:gap-3">
              {chat && (
                <Button asChild size="lg" variant="whatsapp" className="btn-shine max-sm:h-12 max-sm:px-3 max-sm:text-[15px]">
                  <a href={chat} target="_blank" rel="noreferrer">
                    <MessageCircle aria-hidden="true" />
                    اطلب على واتساب
                  </a>
                </Button>
              )}
              <Button asChild size="lg" variant="signal" className="btn-shine max-sm:h-12 max-sm:px-3 max-sm:text-[15px]">
                <Link href="/products">شوف المنتجات</Link>
              </Button>
              {call && (
                <a
                  href={call}
                  className="col-span-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/5 px-4 text-sm font-extrabold text-foreground backdrop-blur transition-colors hover:border-amber-300/50 hover:bg-accent sm:col-span-1 sm:min-h-13 sm:px-7 sm:text-base"
                >
                  <Phone aria-hidden="true" className="size-4 text-amber-300" />
                  أو اتصل بينا
                </a>
              )}
            </div>
          </div>

          <HeroVisual />
        </div>

        {/* Assurance bar: one glass strip under text and banner. */}
        <ul className="animate-rise card-glass mt-8 grid grid-cols-3 divide-x divide-x-reverse divide-white/10 overflow-hidden rounded-3xl border border-white/10 shadow-card [animation-delay:540ms] sm:mt-12">
          {assurances.map(({ icon: Icon, label, detail }) => (
            <li key={label} className="flex flex-col items-center gap-1 px-2 py-3.5 text-center sm:flex-row sm:justify-center sm:gap-3 sm:px-4 sm:py-4 sm:text-start">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-signal/40 bg-signal/10 text-signal sm:size-11">
                <Icon aria-hidden="true" className="size-4 sm:size-5" />
              </span>
              <span>
                <span className="block text-[13px] font-black leading-tight sm:text-base">{label}</span>
                <span className="mt-0.5 hidden text-xs text-muted-foreground sm:block">{detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </Container>

      <div aria-hidden="true" className="bg-signal-gold-line relative h-px" />
    </section>
  );
}
