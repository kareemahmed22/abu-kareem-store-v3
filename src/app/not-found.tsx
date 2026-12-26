import type { Metadata } from "next";
import Link from "next/link";

import { SiteShell } from "@/components/layout/site-shell";
import { StatusScreen } from "@/components/shared/status-screen";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "الصفحة غير موجودة" };

export default function NotFound() {
  return (
    <SiteShell>
      <StatusScreen
        eyebrow="٤٠٤"
        title="الصفحة غير موجودة"
        description="الرابط غير صحيح أو أن الصفحة لم تعد متاحة."
      >
        <Button asChild>
          <Link href="/">العودة للرئيسية</Link>
        </Button>
      </StatusScreen>
    </SiteShell>
  );
}
