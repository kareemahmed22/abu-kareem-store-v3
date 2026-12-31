"use client";

import { LayoutGrid, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { shopPhoneHref, shopWhatsappHref } from "@/lib/whatsapp";

const itemClass =
  "flex min-h-10 items-center justify-center gap-1.5 rounded-full px-2 text-xs font-extrabold leading-none";

/**
 * Compact floating thumb bar on phones: the three things a shop visitor
 * actually does, icon beside label in one short row. Hidden from `md` up,
 * where the header already carries them, and hidden while the side menu is
 * open (see `data-mobile-nav-open` in globals.css) so it never competes
 * with the drawer. The footer reserves matching bottom space so the bar
 * covers nothing at the end of the scroll.
 */
export function MobileActionBar() {
  const pathname = usePathname();
  const onProducts = pathname === "/products" || pathname.startsWith("/products/");
  const call = shopPhoneHref();
  const chat = shopWhatsappHref("أهلًا محل أبو كريم، عندي سؤال.");

  return (
    <nav
      aria-label="تواصل سريع"
      className="mobile-action-bar animate-bar-in card-glass fixed inset-x-3 bottom-[max(0.375rem,env(safe-area-inset-bottom))] z-40 mx-auto grid max-w-sm grid-cols-3 gap-1 rounded-full border border-white/15 bg-background/85 p-1 text-foreground shadow-raised backdrop-blur-xl transition-[opacity,transform,visibility] duration-300 md:hidden"
    >
      <Link
        href="/products"
        aria-current={onProducts ? "page" : undefined}
        className={`${itemClass} hover:bg-accent aria-[current=page]:bg-aurora aria-[current=page]:text-white`}
      >
        <LayoutGrid aria-hidden="true" className="size-4 shrink-0" />
        المنتجات
      </Link>
      {call && (
        <a href={call} className={`${itemClass} hover:bg-accent`}>
          <Phone aria-hidden="true" className="size-4 shrink-0" />
          اتصل
        </a>
      )}
      {chat && (
        <a
          href={chat}
          target="_blank"
          rel="noreferrer"
          className={`${itemClass} bg-whatsapp text-whatsapp-foreground`}
        >
          <MessageCircle aria-hidden="true" className="size-4 shrink-0" />
          واتساب
        </a>
      )}
    </nav>
  );
}
