"use client";

import { Menu, MessageCircle, Phone, Radio, Search, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { Dialog } from "radix-ui";
import { useEffect, useState } from "react";

import { InstallAppButton } from "@/components/pwa/install-app-button";
import { Button } from "@/components/ui/button";
import { searchHref } from "@/config/navigation";
import { shopPhoneHref, shopWhatsappHref } from "@/lib/whatsapp";

import { NavLinks } from "./nav-links";

export function MobileNavigation() {
  const [open, setOpen] = useState(false);
  const call = shopPhoneHref();
  const chat = shopWhatsappHref("أهلًا محل أبو كريم، عندي سؤال.");

  // Flag the open drawer on <html> so the floating mobile action bar can
  // step aside instead of crowding the side menu (see globals.css).
  useEffect(() => {
    if (!open) return;
    document.documentElement.dataset.mobileNavOpen = "true";
    return () => {
      delete document.documentElement.dataset.mobileNavOpen;
    };
  }, [open]);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden">
          <Menu aria-hidden="true" className="size-6" />
          <span className="sr-only">فتح القائمة</span>
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 data-[state=open]:animate-in data-[state=open]:fade-in" />
        <Dialog.Content
          aria-describedby={undefined}
          className="bg-aurora-wash fixed inset-y-0 start-0 z-50 flex w-[min(20rem,85vw)] flex-col gap-4 overflow-y-auto border-e border-white/10 bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-foreground shadow-raised"
        >
          <div className="flex items-center justify-between">
            <Dialog.Title className="text-lg font-bold">القائمة</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon">
                <X aria-hidden="true" className="size-6" />
                <span className="sr-only">إغلاق القائمة</span>
              </Button>
            </Dialog.Close>
          </div>
          {/* First thing under the header, full width and with no dismiss
              X: at the drawer bottom it sat below the fold and the owner
              reported twice that he could not find it. */}
          <InstallAppButton
            hideDismiss
            className="w-full [&>span:first-child]:w-full [&>span:first-child>button:first-child]:min-h-12 [&>span:first-child>button:first-child]:flex-1 [&>span:first-child>button:first-child]:justify-center [&>span:first-child>button:first-child]:text-base"
          />
          <nav aria-label="القائمة الرئيسية">
            <NavLinks className="flex-col" onNavigate={() => setOpen(false)} />
          </nav>
          <div className="mt-auto flex flex-col gap-2 border-t pt-4">
            <Button asChild variant="signal" className="justify-start">
              <Link href="/finder" onClick={() => setOpen(false)}>
                <Sparkles aria-hidden="true" />
                اعثر على الجهاز المناسب
              </Link>
            </Button>
            <Button asChild variant="outline" className="justify-start">
              <Link href="/remote-finder" onClick={() => setOpen(false)}>
                <Radio aria-hidden="true" />
                اعثر على الريموت المتوافق
              </Link>
            </Button>
            <Button asChild variant="outline" className="justify-start">
              <Link href={searchHref} onClick={() => setOpen(false)}>
                <Search aria-hidden="true" />
                دوّر على منتج
              </Link>
            </Button>
            {chat && (
              <Button asChild variant="whatsapp" className="justify-start">
                <a href={chat} target="_blank" rel="noreferrer">
                  <MessageCircle aria-hidden="true" />
                  اطلب على واتساب
                </a>
              </Button>
            )}
            {call && (
              <Button asChild variant="secondary" className="justify-start">
                <a href={call}>
                  <Phone aria-hidden="true" />
                  اتصل بينا
                </a>
              </Button>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
