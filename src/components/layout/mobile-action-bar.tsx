"use client";

import { House, LayoutGrid, MessageCircle, Users, Wrench } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { isActivePath } from "@/config/navigation";
import { cn } from "@/lib/utils";

const items = [
  { href: "/", label: "الرئيسية", Icon: House },
  { href: "/products", label: "المنتجات", Icon: LayoutGrid },
  { href: "/services", label: "الخدمات", Icon: Wrench },
  { href: "/technicians", label: "الفنيين", Icon: Users },
  { href: "/contact", label: "التواصل", Icon: MessageCircle },
] as const;

/**
 * The phone's bottom navigation: the five main sections, icon over name,
 * the current page lit in the site's aurora. Hidden from `md` up, where the
 * header carries the same links, and hidden while the side menu is open
 * (see `data-mobile-nav-open` in globals.css). At 390px each of the five
 * gets about 71px, so labels stay on one line without crowding; the footer
 * reserves matching bottom space so the bar covers nothing at scroll end.
 */
export function MobileActionBar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="mobile-action-bar animate-bar-in card-glass fixed inset-x-2 bottom-[max(0.375rem,env(safe-area-inset-bottom))] z-40 grid grid-cols-5 gap-1 rounded-[1.75rem] border border-white/15 bg-background/92 p-1 text-foreground shadow-raised transition-[opacity,transform,visibility] duration-300 md:hidden"
    >
      {items.map(({ href, label, Icon }) => {
        const active = isActivePath(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-[3.25rem] flex-col items-center justify-center gap-0.5 rounded-3xl px-1 py-1.5 text-[0.6875rem] leading-none font-extrabold whitespace-nowrap transition-colors",
              active
                ? "bg-aurora text-white shadow-signal"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <Icon aria-hidden="true" className="size-5 shrink-0" strokeWidth={active ? 2.4 : 2} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
