"use client";

import { LayoutGrid, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { shopPhoneHref, shopWhatsappHref } from "@/lib/whatsapp";

/**
 * Fixed thumb bar on phones: the three things a shop visitor actually does.
 * Hidden from `md` up, where the header already carries them.
 */
export function MobileActionBar() {
  const pathname = usePathname();
  const onProducts = pathname === "/products" || pathname.startsWith("/products/");
  const call = shopPhoneHref();
  const chat = shopWhatsappHref("أهلًا محل أبو كريم، عندي سؤال.");

  return (
    <nav
      aria-label="تواصل سريع"
      className="animate-bar-in card-glass fixed inset-x-4 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-40 grid grid-cols-3 gap-1 rounded-full border border-white/15 bg-background/80 p-1 text-foreground shadow-raised backdrop-blur-xl md:hidden"
    >
      <Link
        href="/products"
        aria-current={onProducts ? "page" : undefined}
        className="flex min-h-11 flex-col items-center justify-center gap-0 rounded-full text-[11px] font-extrabold leading-tight hover:bg-accent aria-[current=page]:bg-aurora aria-[current=page]:text-white"
      >
        <LayoutGrid aria-hidden="true" className="size-[18px]" />
        المنتجات
      </Link>
      {call && (
        <a
          href={call}
          className="flex min-h-11 flex-col items-center justify-center gap-0 rounded-full text-[11px] font-extrabold leading-tight hover:bg-accent"
        >
          <Phone aria-hidden="true" className="size-[18px]" />
          اتصل
        </a>
      )}
      {chat && (
        <a
          href={chat}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-full bg-whatsapp text-xs font-extrabold text-whatsapp-foreground"
        >
          <MessageCircle aria-hidden="true" className="size-[18px]" />
          واتساب
        </a>
      )}
    </nav>
  );
}
