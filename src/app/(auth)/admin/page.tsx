import type { Metadata } from "next";
import Link from "next/link";

import { PageMain } from "@/components/layout/page-main";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { loadOwnerDashboard } from "@/features/admin-stats/service";
import { StatsDashboard } from "@/features/admin-stats/stats-dashboard";
import { hasPermission } from "@/features/auth/roles";
import { requirePermission } from "@/features/auth/session";
import { UserSummary } from "@/features/auth/user-summary";
import { countPendingStockAlerts } from "@/features/stock-alerts/service";
import { createClient } from "@/lib/supabase/server";
import { formatNumber } from "@/lib/utils/format";

export const metadata: Metadata = { title: "منطقة الإدارة" };

export default async function AdminPage() {
  const user = await requirePermission("admin:access", "/admin");
  // Statistics are the owner's alone (the RPCs refuse everyone else too).
  const isOwner = hasPermission(user, "accounts:manage");
  const db = await createClient();
  const dashboard = isOwner ? await loadOwnerDashboard(db) : null;
  const pendingAlerts = await countPendingStockAlerts(db);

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
        <Button asChild size="lg" variant="secondary">
          <Link href="/admin/stock-alerts">
            طلبات تنبيه رجوع منتج
            {pendingAlerts > 0 && <> ({formatNumber(pendingAlerts)} منتظر)</>}
          </Link>
        </Button>
        {isOwner && (
          <Button asChild size="lg" variant="outline">
            <Link href="/admin/accounts">الحسابات والصلاحيات</Link>
          </Button>
        )}
      </UserSummary>
      {isOwner && <StatsDashboard dashboard={dashboard} />}
    </PageMain>
  );
}
