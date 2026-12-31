import type { Metadata } from "next";
import Link from "next/link";

import { PageMain } from "@/components/layout/page-main";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { hasPermission } from "@/features/auth/roles";
import { requirePermission } from "@/features/auth/session";
import { UserSummary } from "@/features/auth/user-summary";

export const metadata: Metadata = { title: "حسابي" };

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const user = await requirePermission("account:view", "/account");
  const { error } = await searchParams;

  return (
    <PageMain>
      <PageHeader title="حسابي" description="بيانات حسابك في المحل." />
      <UserSummary user={user}>
        {error === "forbidden" && (
          <p role="alert" className="font-bold text-destructive">
            ليست لديك صلاحية لفتح هذه الصفحة. لو محتاج صلاحيات إدارة، اطلبها من مالك المحل
            يمنحها لحسابك من صفحة «الحسابات والصلاحيات».
          </p>
        )}
        {hasPermission(user, "admin:access") && (
          <Button asChild>
            <Link href="/admin">منطقة الإدارة</Link>
          </Button>
        )}
        {hasPermission(user, "technician:self") && (
          <Button asChild>
            <Link href="/technician">صفحة الفني</Link>
          </Button>
        )}
      </UserSummary>
    </PageMain>
  );
}
