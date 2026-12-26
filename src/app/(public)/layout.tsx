import { SiteShell } from "@/components/layout/site-shell";
import { VisitTracker } from "@/features/visits/visit-tracker";

export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <SiteShell>
      <VisitTracker />
      {children}
    </SiteShell>
  );
}
