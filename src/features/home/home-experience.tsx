import type { CSSProperties } from "react";

import {
  ArrowLeft,
  ChevronDown,
  MapPin,
  MessageCircle,
  Phone,
  Radio,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Truck,
  Wrench,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { Container } from "@/components/layout/container";
import { SectionHeading } from "@/components/shared/section-heading";
import { ShareSiteButton } from "@/components/shared/share-site-button";
import { Button } from "@/components/ui/button";
import { businessDetails } from "@/config/business";
import { categoryHref, productCategories } from "@/features/products/categories";
import { CategoryIcon } from "@/features/products/components/category-icon";
import { ProductCard } from "@/features/products/components/product-card";
import type { Product } from "@/features/products/types";
import { pricingNote, serviceRequestHref, services } from "@/features/services/services";
import { shopPhoneHref, shopWhatsappHref } from "@/lib/whatsapp";

import { heroBannerAlt, heroBannerSrc } from "./hero-banner";
import { RailDots } from "./rail-dots";

/**
 * Orbital-night home experience:
 * 1) split cinematic hero — copy, search and actions beside the owner's
 *    banner framed in glowing orbit rings with floating service chips,
 * 2) bento shortcuts to finder / compare / products,
 * 3) colour-coded category rail, 4) featured products snap slider,
 * 5) services accordion, 6) trust + contact finale.
 * No invented prices, hours or ratings. Mobile first, no giant buttons.
 */

export function PortalHero() {
  const chat = shopWhatsappHref("أهلًا محل أبو كريم، محتاج جهاز أو خدمة تركيب/صيانة.");
  const call = shopPhoneHref();

  return (
    <section
      aria-labelledby="hero-title"
      className="theme-dark bg-signal-arcs relative overflow-hidden text-foreground"
    >
      <div aria-hidden="true" className="bg-orbit-grid pointer-events-none absolute inset-0" />
      <div aria-hidden="true" className="bg-stars animate-arc-pulse pointer-events-none absolute inset-0 opacity-50" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 start-1/4 size-80 rounded-full bg-[radial-gradient(closest-side,rgb(59_130_246/0.16),transparent)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 end-0 size-96 rounded-full bg-[radial-gradient(closest-side,rgb(34_211_238/0.22),transparent)]"
      />

      <Container className="relative grid items-center gap-6 py-8 sm:py-14 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:py-20">
        <div className="animate-rise">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-[13px] font-extrabold text-cyan-200">
            <span aria-hidden="true" className="animate-glow-dot size-2 rounded-full bg-emerald-400" />
            محل أبو كريم للدش والإلكترونيات
          </p>
          <h1 id="hero-title" className="text-display mt-4 text-balance">
            <span className="text-signal-gradient">رسيفرات وأطباق دش وشاشات</span>
            <br />
            بيع وتركيب <span className="text-gold-gradient">وصيانة</span>
          </h1>
          <p className="mt-3 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            صورة أوضح وإشارة ثابتة من غير لف كتير. اختار جهازك، قارن بين
            الاختيارات، واطلب على واتساب{businessDetails.address ? ` — إحنا في ${businessDetails.address}` : ""}.
          </p>

          {/* Quick search straight into the catalog filter. */}
          <form
            action="products/"
            method="get"
            role="search"
            className="card-glass ring-aurora mt-6 flex items-center gap-2 rounded-full border border-white/15 p-1.5 sm:max-w-xl"
          >
            <Search aria-hidden="true" className="ms-3 size-5 shrink-0 text-signal" />
            <label htmlFor="home-search" className="sr-only">
              دوّر على منتج
            </label>
            <input
              id="home-search"
              name="q"
              type="search"
              placeholder="دوّر على رسيفر أو طبق أو ريموت…"
              className="min-h-11 w-full bg-transparent text-base font-bold text-foreground outline-none placeholder:text-muted-foreground"
            />
            <button
              type="submit"
              className="btn-shine bg-aurora min-h-11 shrink-0 rounded-full px-5 text-sm font-black text-white transition-transform active:scale-95 sm:px-7 sm:text-base"
            >
              دوّر
            </button>
          </form>

          <div className="mt-5 flex flex-wrap gap-2 sm:gap-2.5">
            {chat && (
              <a
                href={chat}
                target="_blank"
                rel="noreferrer"
                className="btn-shine inline-flex min-h-11 items-center gap-2 rounded-full bg-[#22c55e] px-4 text-sm font-black text-[#052e12] shadow-card transition-transform hover:-translate-y-0.5 active:scale-95 sm:px-5"
              >
                <MessageCircle aria-hidden="true" className="size-4" />
                كلمنا واتساب
              </a>
            )}
            {call && (
              <a
                href={call}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 text-sm font-black transition-all hover:-translate-y-0.5 hover:border-amber-300/60 sm:px-5"
              >
                <Phone aria-hidden="true" className="size-4 text-amber-300" />
                اتصل بينا
              </a>
            )}
            {businessDetails.mapUrl && (
              <a
                href={businessDetails.mapUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 text-sm font-black transition-all hover:-translate-y-0.5 hover:border-signal/70 sm:px-5"
              >
                <MapPin aria-hidden="true" className="size-4 text-signal" />
                مكان المحل
              </a>
            )}
            <ShareSiteButton />
          </div>
        </div>

        {/* Owner banner in an orbital frame with floating chips. */}
        <div className="animate-rise-slow relative mx-auto w-full max-w-xl [animation-delay:180ms] lg:max-w-none">
          <div
            aria-hidden="true"
            className="animate-orbit pointer-events-none absolute -inset-6 rounded-[3rem] border border-dashed border-cyan-300/25 sm:-inset-8"
          />
          <div
            aria-hidden="true"
            className="animate-orbit-reverse pointer-events-none absolute -inset-12 hidden rounded-[4rem] border border-violet/15 sm:block"
          />
          <div className="ring-aurora relative overflow-hidden rounded-[1.75rem] border border-white/15 shadow-raised sm:rounded-[2rem]">
            <div className="relative aspect-[1024/533] w-full overflow-hidden">
              <Image
                src={heroBannerSrc}
                alt={heroBannerAlt}
                width={1024}
                height={533}
                priority
                fetchPriority="high"
                sizes="(min-width: 1024px) 50vw, 100vw"
                className="banner-parallax size-full object-cover object-[center_28%]"
              />
              <div
                aria-hidden="true"
                className="animate-banner-shine pointer-events-none absolute inset-0 bg-gradient-to-l from-transparent via-white/15 to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#020a18]/45 via-transparent to-transparent"
              />
            </div>
          </div>
          <p className="animate-float card-glass absolute -bottom-4 start-4 inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-[13px] font-black shadow-card sm:start-6">
            <Wrench aria-hidden="true" className="size-4 text-amber-300" />
            تركيب وصيانة وضبط إشارة
          </p>
          <p className="animate-float-late card-glass absolute -top-4 end-4 inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-[13px] font-black shadow-card sm:end-6">
            <Truck aria-hidden="true" className="size-4 text-signal" />
            فني لحد عندك
          </p>
        </div>
      </Container>
      <div aria-hidden="true" className="bg-signal-gold-line relative h-px" />
    </section>
  );
}

const bentoCards = [
  {
    href: "/finder",
    icon: Sparkles,
    title: "اعثر على الجهاز المناسب",
    detail: "جاوب 4 أسئلة بسيطة، ونرشّح لك اللي يناسب احتياجك وميزانيتك.",
    classes: "from-amber-400/25 via-orange-500/10 to-transparent border-amber-300/40",
    iconClasses: "bg-gradient-to-br from-amber-300 to-amber-500 text-[#2a1a02]",
    span: "sm:col-span-2",
  },
  {
    href: "/compare",
    icon: Scale,
    title: "قارن بين الأجهزة",
    detail: "حط جهازين أو أكتر جنب بعض، وشوف الفرق في المواصفات والمميزات والعيوب.",
    classes: "from-blue-500/20 via-sky-500/10 to-transparent border-blue-300/40",
    iconClasses: "bg-gradient-to-br from-sky-500 to-blue-700 text-white",
    span: "",
  },
  {
    href: "/remote-finder",
    icon: Radio,
    title: "الريموت ضاع أو عطل؟",
    detail: "اختار نوع الجهاز والماركة، وهنرشّح لك الريموت البديل المتوافق.",
    classes: "from-emerald-400/25 via-teal-500/10 to-transparent border-emerald-300/40",
    iconClasses: "bg-gradient-to-br from-emerald-300 to-teal-600 text-[#022c22]",
    span: "sm:col-span-2",
  },
  {
    href: "/products",
    icon: Search,
    title: "شوف كل المنتجات",
    detail: "شوف كل اللي عندنا، ودوّر أو صفّي حسب القسم والتوفر.",
    classes: "from-cyan-400/25 via-sky-500/10 to-transparent border-cyan-300/40",
    iconClasses: "bg-gradient-to-br from-cyan-300 to-sky-600 text-[#03202b]",
    span: "",
  },
];

export function ExperienceBento() {
  return (
    <section aria-labelledby="experience-title" className="relative overflow-hidden py-8 sm:py-14">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 end-1/4 size-72 rounded-full bg-[radial-gradient(closest-side,rgb(59_130_246/0.16),transparent)]"
      />
      <Container className="relative">
        <SectionHeading
          id="experience-title"
          eyebrow="ساعد نفسك تختار"
          title="مش عارف تبدأ منين؟"
          description="أربع طرق سريعة توصّلك للجهاز الصح، من غير ما تقلّب في كل المنتجات."
        />
        <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4">
          {bentoCards.map(({ href, icon: Icon, title, detail, classes, iconClasses, span }, index) => (
            <li
              key={href}
              data-reveal
              style={{ "--reveal-delay": `${index * 80}ms` } as CSSProperties}
              className={span}
            >
              <Link
                href={href}
                className={`card-lift group relative flex h-full items-start gap-4 overflow-hidden rounded-3xl border bg-gradient-to-l ${classes} bg-card p-5 shadow-card sm:p-6`}
              >
                <span
                  className={`flex size-12 shrink-0 items-center justify-center rounded-2xl shadow-card transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6 sm:size-14 ${iconClasses}`}
                >
                  <Icon aria-hidden="true" className="size-6 sm:size-7" />
                </span>
                <span className="min-w-0">
                  <span className="block text-lg font-black sm:text-xl">{title}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">
                    {detail}
                  </span>
                  <span className="mt-3 inline-flex items-center gap-1 text-sm font-extrabold text-primary">
                    ابدأ من هنا
                    <ArrowLeft
                      aria-hidden="true"
                      className="size-4 transition-transform group-hover:-translate-x-1"
                    />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}

const categoryHues: Record<string, string> = {
  receivers: "from-cyan-400/30 to-sky-600/10 border-cyan-300/40 text-cyan-300",
  remotes: "from-blue-400/30 to-blue-700/10 border-blue-300/40 text-blue-300",
  screens: "from-indigo-400/25 to-indigo-700/10 border-indigo-300/35 text-indigo-200",
  dishes: "from-amber-400/30 to-orange-600/10 border-amber-300/40 text-amber-300",
  accessories: "from-emerald-400/30 to-teal-600/10 border-emerald-300/40 text-emerald-300",
};

export function CategoryRail() {
  return (
    <section aria-labelledby="categories-title" className="relative overflow-hidden pb-9 sm:pb-14">
      <Container className="relative">
        <SectionHeading
          id="categories-title"
          eyebrow="أقسام المحل"
          title="بتدوّر على إيه؟"
          description="اختار القسم، وهنعرض لك منتجاته على طول."
        />
      </Container>
      <ul className="relative flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:gap-4 sm:px-6 lg:mx-auto lg:grid lg:max-w-6xl lg:grid-cols-5 lg:overflow-visible lg:px-8 [&::-webkit-scrollbar]:hidden">
        {productCategories.map((category, index) => (
          <li
            key={category.id}
            data-reveal
            style={{ "--reveal-delay": `${index * 70}ms` } as CSSProperties}
            className="w-36 shrink-0 snap-start sm:w-44 lg:w-auto"
          >
            <Link
              href={categoryHref(category.id)}
              className="card-glass card-lift group relative flex h-full flex-col gap-3 overflow-hidden rounded-3xl border bg-card p-4 shadow-card sm:p-5"
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute -top-10 -end-10 size-24 rounded-full bg-gradient-to-br ${categoryHues[category.id] ?? ""} opacity-50 [mask-image:radial-gradient(closest-side,#000,transparent)] transition-opacity group-hover:opacity-100`}
              />
              <span
                className={`relative flex size-11 items-center justify-center rounded-2xl border bg-gradient-to-br shadow-card transition-transform duration-300 group-hover:scale-110 sm:size-14 ${categoryHues[category.id] ?? "border-signal/40 text-signal"}`}
              >
                <CategoryIcon id={category.id} className="size-6 sm:size-8" />
              </span>
              <span className="relative">
                <span className="block text-base font-black sm:text-lg">{category.label}</span>
                <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground sm:text-sm">
                  {category.description}
                </span>
              </span>
              <span className="relative mt-auto inline-flex items-center gap-1 text-sm font-extrabold text-primary">
                شوف القسم
                <ArrowLeft aria-hidden="true" className="size-4 transition-transform group-hover:-translate-x-1" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function FeaturedRail({ products }: { products: readonly Product[] }) {
  if (products.length === 0) return null;
  return (
    <section aria-labelledby="featured-title" className="relative overflow-hidden pb-9 sm:pb-14">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 -start-24 size-72 rounded-full bg-[radial-gradient(closest-side,rgb(34_211_238/0.13),transparent)]"
      />
      <Container className="relative">
        <SectionHeading
          id="featured-title"
          eyebrow="اختيارات من المحل"
          title="منتجات تستاهل تشوفها"
          description="اسحب وشوف، واللي يعجبك اطلبه على واتساب على طول."
          action={
            <Button asChild variant="outline">
              <Link href="/products">
                شوف الكل
                <ArrowLeft aria-hidden="true" />
              </Link>
            </Button>
          }
        />
      </Container>
      {/* One compact card plus a clear peek of the next, so the swipe
          affordance reads at a glance without the card filling the phone. */}
      <ul
        id="featured-rail"
        className="scroll-smooth relative flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-px-4 px-4 pb-2 [scrollbar-width:none] sm:gap-4 sm:scroll-px-6 sm:px-6 lg:mx-auto lg:grid lg:max-w-6xl lg:grid-cols-4 lg:overflow-visible lg:px-8 [&::-webkit-scrollbar]:hidden"
      >
        {products.map((product, index) => (
          <li
            key={product.slug}
            data-reveal
            style={{ "--reveal-delay": `${(index % 4) * 70}ms` } as CSSProperties}
            className="w-[62%] max-w-60 shrink-0 snap-start sm:w-[38%] sm:max-w-none lg:w-auto"
          >
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
      <RailDots targetId="featured-rail" count={products.length} label="منتج" />
    </section>
  );
}

export function ServicesAccordion() {
  return (
    <section
      aria-labelledby="services-title"
      className="theme-dark bg-signal-arcs relative overflow-hidden py-8 text-foreground sm:py-14"
    >
      <div aria-hidden="true" className="bg-orbit-grid pointer-events-none absolute inset-0 opacity-70" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 end-0 size-72 rounded-full bg-[radial-gradient(closest-side,rgb(251_191_36/0.13),transparent)]"
      />
      <Container className="relative">
        <SectionHeading
          id="services-title"
          eyebrow="خدمات المحل"
          title="تركيب وصيانة وضبط إشارة"
          description={pricingNote}
          action={
            <Button asChild variant="signal">
              <Link href="/services">
                شوف كل الخدمات
                <ArrowLeft aria-hidden="true" />
              </Link>
            </Button>
          }
        />
        <div className="overflow-hidden rounded-3xl border border-white/10 shadow-raised">
          {services.map((service, index) => {
            const Icon = service.icon;
            return (
              <details
                key={service.id}
                data-reveal
                style={{ "--reveal-delay": `${index * 60}ms` } as CSSProperties}
                className="accordion-smooth group border-b border-white/10 bg-white/[0.06] last:border-b-0 open:bg-white/[0.08]"
              >
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 marker:hidden sm:px-6 [&::-webkit-details-marker]:hidden">
                  <span className="bg-aurora flex size-10 shrink-0 items-center justify-center rounded-xl text-white shadow-card sm:size-11">
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <span className="flex-1 text-base font-black sm:text-lg">{service.title}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className="size-5 shrink-0 text-amber-300 transition-transform duration-300 group-open:rotate-180"
                  />
                </summary>
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-4 ps-[4.25rem] sm:px-6 sm:ps-[5.5rem]">
                  <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                    {service.description}
                  </p>
                  <Button asChild variant="secondary" className="shrink-0">
                    <Link href={serviceRequestHref(service.id)}>
                      اطلب الخدمة
                      <ArrowLeft aria-hidden="true" />
                      <span className="sr-only">: {service.title}</span>
                    </Link>
                  </Button>
                </div>
              </details>
            );
          })}
        </div>
      </Container>
    </section>
  );
}

const trustItems = [
  { icon: Wrench, label: "تركيب وصيانة", detail: "طبق ورسيفر وشاشة" },
  { icon: ShieldCheck, label: "من المحل نفسه", detail: "بيع وتركيب وصيانة" },
  { icon: Truck, label: "فني لحد عندك", detail: "لتركيب وصيانة في البيت" },
];

export function TrustContact() {
  const chat = shopWhatsappHref("أهلًا محل أبو كريم، محتاج جهاز أو فني تركيب/صيانة.");
  const call = shopPhoneHref();
  const { address, mapUrl, phone } = businessDetails;

  return (
    <section aria-labelledby="contact-cta-title" className="py-8 sm:py-14">
      <Container>
        <div
          data-reveal
          className="theme-dark bg-signal-arcs ring-aurora relative overflow-hidden rounded-[1.75rem] border border-amber-300/25 p-6 text-foreground shadow-raised sm:rounded-[2rem] sm:p-10"
        >
          <div aria-hidden="true" className="bg-stars pointer-events-none absolute inset-0 opacity-40" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 end-0 size-64 rounded-full bg-[radial-gradient(closest-side,rgb(251_191_36/0.18),transparent)]"
          />
          <div className="relative grid gap-7 lg:grid-cols-[1.2fr_1fr] lg:gap-10">
            <div>
              <h2 id="contact-cta-title" className="text-section">
                ليه <span className="text-gold-gradient">أبو كريم؟</span>
              </h2>
              <p className="mt-2 max-w-xl text-muted-foreground">
                تشتري الجهاز وتركّبه وتصلّحه من مكان واحد. اختار اللي محتاجه
                وكلمنا، ونتفق على كل حاجة قبل التنفيذ.
              </p>
              <ul className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
                {trustItems.map(({ icon: Icon, label, detail }) => (
                  <li
                    key={label}
                    className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-white/10 px-2 py-3 text-center transition-colors hover:border-cyan-300/40"
                  >
                    <Icon aria-hidden="true" className="size-5 text-signal" />
                    <span className="text-[13px] font-black leading-tight sm:text-sm">{label}</span>
                    <span className="hidden text-xs text-muted-foreground sm:block">{detail}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col justify-center gap-3">
              {phone && (
                <p dir="ltr" className="text-start text-2xl font-black tracking-wide text-signal sm:text-3xl">
                  {phone.replace("+20", "0")}
                </p>
              )}
              {address && (
                <p className="inline-flex w-fit items-center gap-2 rounded-full border border-amber-300/40 bg-amber-300/10 px-4 py-2 text-sm font-extrabold text-amber-200">
                  <MapPin aria-hidden="true" className="size-4" />
                  {address}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                {chat && (
                  <Button asChild size="lg" variant="whatsapp" className="btn-shine max-sm:h-12 max-sm:px-2 max-sm:text-sm">
                    <a href={chat} target="_blank" rel="noreferrer">
                      <MessageCircle aria-hidden="true" />
                      كلمنا واتساب
                    </a>
                  </Button>
                )}
                {call && (
                  <Button
                    asChild
                    size="lg"
                    variant="outline"
                    className="border-white/30 bg-transparent text-foreground hover:bg-accent hover:text-foreground max-sm:h-12 max-sm:px-2 max-sm:text-sm"
                  >
                    <a href={call}>
                      <Phone aria-hidden="true" />
                      اتصل بينا
                    </a>
                  </Button>
                )}
                {mapUrl && (
                  <Button asChild size="lg" variant="signal" className="btn-shine col-span-2 max-sm:h-12 max-sm:px-2 max-sm:text-sm">
                    <a href={mapUrl} target="_blank" rel="noreferrer">
                      <MapPin aria-hidden="true" />
                      افتح في خرائط جوجل
                    </a>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
