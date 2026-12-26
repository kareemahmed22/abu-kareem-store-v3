import type { Metadata } from "next";
import Link from "next/link";

import { PageMain } from "@/components/layout/page-main";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { hasPermission } from "@/features/auth/roles";
import { requirePermission } from "@/features/auth/session";
import { UserSummary } from "@/features/auth/user-summary";

export const metadata: Metadata = { title: "منطقة الإدارة" };

export default async function AdminPage() {
  const user = await requirePermission("admin:access", "/admin");

  return (
    <PageMain>
      <PageHeader title="منطقة الإدارة" description="متاحة لمالك المحل ومديره فقط." />
      <UserSummary user={user}>
        <Button asChild size="lg">
          <Link href="/admin/products">إدارة المنتجات</Link>
        </Button>
        <Button asChild size="lg" variant="secondary">
          <Link href="/admin/technicians">إدارة الفنيين</Link>
        </Button>
        {hasPermission(user, "accounts:manage") && (
          <Button asChild size="lg" variant="outline">
            <Link href="/admin/accounts">الحسابات والصلاحيات</Link>
          </Button>
        )}
      </UserSummary>
    </PageMain>
  );
}
