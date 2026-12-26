import type { Metadata } from "next";

import { MessageCircle, Phone, RotateCcw, WifiOff } from "lucide-react";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { formatShopPhone, shopPhoneHref, shopWhatsappHref } from "@/lib/whatsapp";

export const metadata: Metadata = {
  title: "أنت غير متصل بالإنترنت",
  description: "صفحة محل أبو كريم عند انقطاع الاتصال بالإنترنت.",
  robots: { index: false, follow: false },
};

/**
 * Offline fallback, precached by public/sw.js and shown when a navigation
 * fails without a network. Deliberately plain server-rendered HTML with
 * anchor links only (no client JS), so it works straight from the cache;
 * the inline background keeps the dark identity even if the CSS bundle
 * itself was never cached.
 */
export default function OfflinePage() {
  const chat = shopWhatsappHref("أهلًا محل أبو كريم، عندي سؤال.");
  const call = shopPhoneHref();
  const displayPhone = formatShopPhone();

  return (
    <PageMain
      className="theme-dark bg-signal-arcs relative flex items-center overflow-hidden py-16 text-foreground"
      style={{ backgroundColor: "#030d1d", color: "#eef6ff" }}
    >
      <Container className="relative flex flex-col items-center gap-5 text-center">
        <span className="flex size-20 items-center justify-center rounded-full border border-signal/40 bg-signal/10">
          <WifiOff aria-hidden="true" className="size-10 text-signal" />
        </span>
        <p className="text-lg font-bold text-signal">محل أبو كريم</p>
        <h1 className="text-title">أنت غير متصل بالإنترنت دلوقتي</h1>
        <p className="max-w-prose text-muted-foreground">
          شكله النت فصل. اتأكد من الاتصال وجرّب تاني، ولو محتاجنا بسرعة كلمنا واتساب أو
          اتصل بينا على طول.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {/* Full reload on purpose: client-side navigation cannot work
              from the cached offline page without a network. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-signal px-6 font-extrabold text-[#03202b] hover:bg-signal/90"
          >
            <RotateCcw aria-hidden="true" className="size-5" />
            جرّب تاني
          </a>
          {chat && displayPhone && (
            <a
              href={chat}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-whatsapp px-6 font-extrabold text-whatsapp-foreground hover:bg-whatsapp/90"
            >
              <MessageCircle aria-hidden="true" className="size-5" />
              واتساب <bdi dir="ltr">{displayPhone}</bdi>
            </a>
          )}
          {call && displayPhone && (
            <a
              href={call}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 px-6 font-extrabold hover:bg-accent"
            >
              <Phone aria-hidden="true" className="size-5 text-signal" />
              اتصل <bdi dir="ltr">{displayPhone}</bdi>
            </a>
          )}
        </div>
      </Container>
    </PageMain>
  );
}
