import { SiteShell } from "@/components/layout/site-shell";

// Layout only: it protects nothing. Each protected page calls `requirePermission`.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return <SiteShell>{children}</SiteShell>;
}
