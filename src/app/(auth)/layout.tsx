import type { Metadata } from "next";

import { SiteShell } from "@/components/layout/site-shell";

// Login, account, admin and password reset are never for search engines.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// Layout only: it protects nothing. Each protected page calls `requirePermission`.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return <SiteShell>{children}</SiteShell>;
}
