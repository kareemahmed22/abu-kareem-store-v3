import { MessageCircle, Phone, Search } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { searchHref } from "@/config/navigation";
import { OwnerNotificationBell } from "@/features/technician-change-requests/components/owner-notifications";
import { formatShopPhone, shopPhoneHref, shopWhatsappHref } from "@/lib/whatsapp";

import { BrandMark } from "./brand-mark";
import { Container } from "./container";
import { MobileNavigation } from "./mobile-navigation";
import { NavLinks } from "./nav-links";
import { ThemeToggle } from "./theme-toggle";

export function SiteHeader() {
  const call = shopPhoneHref();
  const chat = shopWhatsappHref("أهلًا محل أبو كريم، عندي سؤال.");
  const displayPhone = formatShopPhone();

  return (
    <header className="sticky top-2 z-40 px-2.5 text-foreground sm:top-3 sm:px-6">
      <Container className="header-glow card-glass flex h-14 items-center gap-1 rounded-full border border-white/10 bg-background/90 px-2.5 shadow-raised sm:h-16 sm:gap-2 sm:px-5">
        <MobileNavigation />
        <BrandMark />
        <nav aria-label="القائمة الرئيسية" className="ms-2 hidden lg:block xl:ms-4">
          <NavLinks />
        </nav>
        <div className="ms-auto flex items-center gap-2">
          {/* Owner only: technician change requests, with a counter. */}
          <OwnerNotificationBell />
          <ThemeToggle />
          <Button asChild variant="ghost" size="icon" className="max-sm:hidden">
            <Link href={searchHref}>
              <Search aria-hidden="true" className="size-5" />
              <span className="sr-only">دوّر على منتج</span>
            </Link>
          </Button>
          {call && displayPhone && (
            <a
              href={call}
              className="hidden min-h-11 items-center gap-2 rounded-full border border-border px-4 font-extrabold hover:bg-accent 2xl:flex"
            >
              <Phone aria-hidden="true" className="size-4 text-signal" />
              <bdi dir="ltr" className="whitespace-nowrap">{displayPhone}</bdi>
            </a>
          )}
          {chat && (
            <Button asChild variant="whatsapp" className="max-sm:hidden">
              <a href={chat} target="_blank" rel="noreferrer">
                <MessageCircle aria-hidden="true" />
                <span>اطلب على واتساب</span>
              </a>
            </Button>
          )}
        </div>
      </Container>
    </header>
  );
}
