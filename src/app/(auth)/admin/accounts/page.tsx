import { ShieldCheck, TriangleAlert, UserRoundCog, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  AccountAccessForm,
  GrantAdminForm,
  GrantTechnicianForm,
} from "@/features/admin-accounts/components/account-forms";
import { listAdminAccounts } from "@/features/admin-accounts/service";
import type { AdminAccount, TechnicianAccountOption } from "@/features/admin-accounts/types";
import { listAdminTechnicians } from "@/features/admin-technicians/queries";
import { roleLabels } from "@/features/auth/roles";
import { requirePermission } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatNumber } from "@/lib/utils/format";

export const metadata: Metadata = { title: "الحسابات والصلاحيات" };

function AccountRow({ account, isSelf }: { account: AdminAccount; isSelf: boolean }) {
  const manageable = account.role !== "owner" && !isSelf;
  return (
    <Card className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-bold break-words">
          {account.fullName ?? account.email ?? "حساب بدون اسم"}
        </h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">البريد الإلكتروني</dt>
          <dd className="break-all">
            <bdi dir="ltr">{account.email ?? "—"}</bdi>
          </dd>
          <dt className="text-muted-foreground">الدور</dt>
          <dd className="font-bold">{roleLabels[account.role]}</dd>
          {account.technicianId && (
            <>
              <dt className="text-muted-foreground">سجل الفني المربوط</dt>
              <dd className="font-bold">
                <Link href={`/admin/technicians/${account.technicianId}`} className="underline">
                  {account.technicianName ?? "سجل فني"}
                </Link>
              </dd>
            </>
          )}
          <dt className="text-muted-foreground">تاريخ الإنشاء</dt>
          <dd>{formatDate(new Date(account.createdAt))}</dd>
        </dl>
        <div className="flex flex-wrap gap-2">
          {account.role === "owner" && <Badge variant="notice">مالك المحل</Badge>}
          {account.role === "technician" && account.technicianId && (
            <Badge variant="notice">فني مربوط بسجل</Badge>
          )}
          {account.role === "technician" && !account.technicianId && (
            <Badge variant="danger">فني من غير ربط</Badge>
          )}
          {isSelf && <Badge variant="outline">حسابك</Badge>}
          <Badge variant={account.isActive ? "success" : "danger"}>
            {account.isActive ? "مفعّل" : "موقوف"}
          </Badge>
        </div>
      </div>
      {manageable ? (
        <AccountAccessForm account={account} />
      ) : (
        <p className="text-sm text-muted-foreground">
          {account.role === "owner"
            ? "حساب المالك لا يُعدَّل من هنا، حتى لا يُقفل المحل على صاحبه."
            : "لا يمكنك تغيير صلاحية حسابك أو إيقافه."}
        </p>
      )}
    </Card>
  );
}

export default async function AdminAccountsPage() {
  const user = await requirePermission("accounts:manage", "/admin");

  const db = await createClient();
  let accounts: AdminAccount[] | null = null;
  try {
    accounts = await listAdminAccounts(db);
  } catch (error) {
    unstable_rethrow(error);
    console.error("[admin-accounts] Could not load the account list", error);
  }

  // Records for the technician grant form, with their link state.
  let technicianOptions: TechnicianAccountOption[] | null = null;
  try {
    technicianOptions = (await listAdminTechnicians(db)).map((technician) => ({
      id: technician.id,
      name: technician.name,
      isLinked: technician.accountLink.status === "linked",
      isPending: technician.accountLink.status === "pending",
    }));
  } catch (error) {
    unstable_rethrow(error);
    console.error("[admin-accounts] Could not load technician records", error);
  }

  return (
    <PageMain>
      <PageHeader
        title="الحسابات والصلاحيات"
        description="للمالك فقط: امنح حسابًا صلاحيات مدير المحل أو دور فني مربوط بسجله، أو فعّله وأوقفه واسحب صلاحيته."
      />
      <Container className="flex flex-col gap-6 py-10">
        <Card className="flex flex-col gap-4 p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <ShieldCheck aria-hidden="true" className="size-5 text-primary" />
            إضافة مدير محل
          </h2>
          <GrantAdminForm />
        </Card>

        <Card className="flex flex-col gap-4 p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <UserRoundCog aria-hidden="true" className="size-5 text-primary" />
            ربط حساب فني موجود بسجله
          </h2>
          <p className="text-sm text-muted-foreground">
            إضافة فني جديد بقت من{" "}
            <Link href="/admin/technicians/new" className="font-bold underline">
              صفحة الفنيين
            </Link>{" "}
            على طول، وحسابه يتربط في نفس الخطوة أو أول ما يسجل. النموذج ده لربط حساب مسجل
            أصلًا بسجل فني موجود.
          </p>
          {technicianOptions === null ? (
            <p role="alert" className="text-sm font-bold text-destructive">
              تعذر تحميل سجلات الفنيين. أعد تحميل الصفحة بعد قليل.
            </p>
          ) : (
            <GrantTechnicianForm technicians={technicianOptions} />
          )}
        </Card>

        {accounts === null ? (
          <EmptyState
            icon={TriangleAlert}
            title="تعذر تحميل الحسابات"
            description="حدث خطأ أثناء قراءة البيانات. أعد تحميل الصفحة بعد قليل."
          >
            <Button asChild variant="outline">
              <Link href="/admin/accounts">إعادة المحاولة</Link>
            </Button>
          </EmptyState>
        ) : accounts.length === 0 ? (
          <EmptyState
            icon={Users}
            title="لا توجد حسابات بعد"
            description="الحسابات بتتكون لما الناس تسجل من صفحة الدخول، وبعدها تمنحها الصلاحية من هنا."
          />
        ) : (
          <>
            <p role="status" className="text-sm text-muted-foreground">
              عدد الحسابات: {formatNumber(accounts.length)}
            </p>
            <ul className="flex flex-col gap-3">
              {accounts.map((account) => (
                <li key={account.id}>
                  <AccountRow account={account} isSelf={account.id === user.id} />
                </li>
              ))}
            </ul>
          </>
        )}
      </Container>
    </PageMain>
  );
}
