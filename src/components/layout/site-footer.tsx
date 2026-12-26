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

export function SiteFooter() {
  const { address, workingHours, socialLinks } = businessDetails;
  const call = shopPhoneHref();
  const chat = shopWhatsappHref("أهلًا محل أبو كريم، عندي سؤال.");
  const displayPhone = formatShopPhone();

  return (
    <footer className="theme-dark bg-signal-arcs relative overflow-hidden text-foreground">
      <div aria-hidden="true" className="bg-signal-gold-line absolute inset-x-0 top-0 h-px" />
      <div aria-hidden="true" className="bg-stars pointer-events-none absolute inset-0 opacity-30" />
      <Container className="relative grid gap-8 py-10 sm:grid-cols-2 sm:py-14 lg:grid-cols-[2fr_1fr_1.5fr]">
        <div className="flex flex-col items-start gap-4">
          <BrandMark />
          <p className="max-w-sm text-muted-foreground">{siteConfig.description}</p>
          <div className="flex flex-wrap gap-2">
            {chat && (
              <a
                href={chat}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-whatsapp px-5 font-extrabold text-whatsapp-foreground hover:bg-whatsapp/90"
              >
                <MessageCircle aria-hidden="true" className="size-5" />
                كلمنا واتساب
              </a>
            )}
            {call && (
              <a
                href={call}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 px-5 font-extrabold hover:bg-accent"
              >
                <Phone aria-hidden="true" className="size-5 text-signal" />
                اتصل بينا
              </a>
            )}
            <ShareSiteButton />
            <InstallAppButton />
          </div>
        </div>
        <nav aria-labelledby="footer-nav-title">
          <h2 id="footer-nav-title" className="mb-3 font-black">
            روابط سريعة
          </h2>
          <ul>
            {mainNavigation.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="inline-flex min-h-11 items-center font-bold text-muted-foreground hover:text-signal"
                >
                  {label}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/privacy"
                className="inline-flex min-h-11 items-center font-bold text-muted-foreground hover:text-signal"
              >
                سياسة الخصوصية
              </Link>
            </li>
            <li>
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center gap-2 font-bold text-muted-foreground hover:text-signal"
              >
                <LogIn aria-hidden="true" className="size-5 text-signal" />
                دخول الإدارة
              </Link>
            </li>
          </ul>
        </nav>
        <div>
          <h2 className="mb-3 font-black">بياناتنا</h2>
          <ul className="flex flex-col gap-1">
            {call && displayPhone && (
              <li>
                <a href={call} className="inline-flex min-h-11 items-center gap-3 font-bold hover:text-signal">
                  <Phone aria-hidden="true" className="size-5 shrink-0 text-signal" />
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
                  className="inline-flex min-h-11 items-center gap-3 font-bold hover:text-signal"
                >
                  <MessageCircle aria-hidden="true" className="size-5 shrink-0 text-signal" />
                  <bdi dir="ltr">{displayPhone}</bdi>
                  <span className="text-sm text-muted-foreground">(واتساب)</span>
                </a>
              </li>
            )}
            {address && (
              <li className="flex min-h-11 items-center gap-3 font-bold">
                <MapPin aria-hidden="true" className="size-5 shrink-0 text-signal" />
                {address}
              </li>
            )}
            {workingHours && (
              <li className="flex min-h-11 items-center gap-3 font-bold">
                <Clock aria-hidden="true" className="size-5 shrink-0 text-signal" />
                {workingHours}
              </li>
            )}
          </ul>
          {socialLinks.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-4">
              {socialLinks.map(({ label, url }) => (
                <li key={url}>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center underline"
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
        <Container className="flex flex-wrap items-center justify-between gap-2 py-5 text-sm text-muted-foreground">
          <p>{siteConfig.legalName} — {siteConfig.category}</p>
          <p>بيع وتركيب وصيانة وضبط إشارة</p>
        </Container>
      </div>
    </footer>
  );
}
