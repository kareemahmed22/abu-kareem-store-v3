import { Clock, LogIn, MapPin, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";

import { businessDetails } from "@/config/business";
import { mainNavigation } from "@/config/navigation";
import { siteConfig } from "@/config/site";
import { formatShopPhone, shopPhoneHref, shopWhatsappHref } from "@/lib/whatsapp";

import { InstallAppButton } from "@/components/pwa/install-app-button";
import { ShareSiteButton } from "@/components/shared/share-site-button";

import { BrandMark } from "./brand-mark";
import { Container } from "./container";

const actionClass =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3.5 text-sm font-extrabold transition-transform active:scale-95";
const linkClass =
  "inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-muted-foreground transition-colors hover:text-signal";

export function SiteFooter() {
  const { address, workingHours, socialLinks } = businessDetails;
  const call = shopPhoneHref();
  const chat = shopWhatsappHref("أهلًا محل أبو كريم، عندي سؤال.");
  const displayPhone = formatShopPhone();

  // Bottom padding on phones clears the floating action bar (about
  // 3.5rem with its offset) so no footer link hides under it at the
  // end of the scroll; the dark band extends into that space.
  return (
    <footer className="theme-dark bg-signal-arcs relative overflow-hidden pb-[calc(5.5rem+env(safe-area-inset-bottom))] text-foreground md:pb-0">
      <div aria-hidden="true" className="bg-signal-gold-line absolute inset-x-0 top-0 h-px" />
      <div aria-hidden="true" className="bg-stars pointer-events-none absolute inset-0 opacity-25" />
      <Container className="relative grid gap-7 py-8 sm:grid-cols-2 sm:gap-8 sm:py-11 lg:grid-cols-[2fr_1fr_1.5fr]">
        <div className="flex flex-col items-start gap-3">
          <BrandMark />
          <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
            رسيفرات وشاشات وأطباق دش وريموتات — بيع وتركيب وصيانة في قهبونة، مركز الحسينية.
          </p>
          <div className="grid w-full max-w-md grid-cols-2 gap-2">
            {chat && (
              <a
                href={chat}
                target="_blank"
                rel="noreferrer"
                className={`${actionClass} bg-whatsapp text-whatsapp-foreground hover:bg-whatsapp/90`}
              >
                <MessageCircle aria-hidden="true" className="size-4" />
                كلمنا واتساب
              </a>
            )}
            {call && (
              <a href={call} className={`${actionClass} border border-white/25 hover:bg-accent`}>
                <Phone aria-hidden="true" className="size-4 text-signal" />
                اتصل بينا
              </a>
            )}
            <ShareSiteButton className="col-span-2 grid w-full grid-cols-2 [&>button]:w-full" />
            <InstallAppButton className="col-span-2 w-full [&>span:first-child]:w-full [&>span:first-child>button:first-child]:flex-1 [&>span:first-child>button:first-child]:justify-center" />
          </div>
        </div>

        <nav aria-labelledby="footer-nav-title">
          <h2 id="footer-nav-title" className="mb-1.5 text-base font-black">
            روابط سريعة
          </h2>
          <ul className="grid grid-cols-2 gap-x-4">
            {mainNavigation.map(({ href, label }) => (
              <li key={href}>
                <Link href={href} className={linkClass}>
                  {label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/privacy" className={linkClass}>
                سياسة الخصوصية
              </Link>
            </li>
            <li>
              <Link href="/login" className={linkClass}>
                <LogIn aria-hidden="true" className="size-4 text-signal" />
                دخول الإدارة
              </Link>
            </li>
          </ul>
        </nav>

        <div>
          <h2 className="mb-1.5 text-base font-black">بياناتنا</h2>
          <ul className="flex flex-col text-sm">
            {call && displayPhone && (
              <li>
                <a href={call} className="inline-flex min-h-11 items-center gap-2.5 font-bold hover:text-signal">
                  <Phone aria-hidden="true" className="size-4 shrink-0 text-signal" />
                  <bdi dir="ltr">{displayPhone}</bdi>
                </a>
              </li>
            )}
            {chat && displayPhone && (
              <li>
                <a
                  href={chat}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center gap-2.5 font-bold hover:text-signal"
                >
                  <MessageCircle aria-hidden="true" className="size-4 shrink-0 text-signal" />
                  <bdi dir="ltr">{displayPhone}</bdi>
                  <span className="text-xs text-muted-foreground">(واتساب)</span>
                </a>
              </li>
            )}
            {address && (
              <li className="flex min-h-11 items-center gap-2.5 font-bold">
                <MapPin aria-hidden="true" className="size-4 shrink-0 text-signal" />
                {address}
              </li>
            )}
            {workingHours && (
              <li className="flex min-h-11 items-center gap-2.5 font-bold">
                <Clock aria-hidden="true" className="size-4 shrink-0 text-signal" />
                {workingHours}
              </li>
            )}
          </ul>
          {socialLinks.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-x-4">
              {socialLinks.map(({ label, url }) => (
                <li key={url}>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center text-sm underline"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Container>
      <div className="border-t border-white/10">
        <Container className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-4 text-xs text-muted-foreground sm:text-sm">
          <p>
            {siteConfig.legalName} — {siteConfig.category}
          </p>
          <p>بيع وتركيب وصيانة وضبط إشارة</p>
        </Container>
      </div>
    </footer>
  );
}
