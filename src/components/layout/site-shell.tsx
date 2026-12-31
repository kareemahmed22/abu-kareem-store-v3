import type { ReactNode } from "react";

import { GmailSignInInvite } from "@/features/auth/gmail-signin-invite";
import { CompareBar } from "@/features/products/components/compare";

import { MobileActionBar } from "./mobile-action-bar";
import { ScrollReveal } from "./scroll-reveal";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

export function SiteShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <ScrollReveal />
      <a
        href="#main-content"
        className="sr-only z-50 rounded-md bg-card font-bold text-card-foreground shadow-raised focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:px-4 focus:py-3"
      >
        تخطَّ إلى المحتوى
      </a>
      <SiteHeader />
      <div className="flex flex-1 flex-col">{children}</div>
      <SiteFooter />
      <CompareBar />
      <MobileActionBar />
      {/* Homepage only, anonymous visitors only; dismissible for a month. */}
      <GmailSignInInvite />
    </div>
  );
}
