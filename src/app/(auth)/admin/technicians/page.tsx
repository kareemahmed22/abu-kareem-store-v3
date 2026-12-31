import { Plus, TriangleAlert, Wrench } from "lucide-react";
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
import { deleteTechnician, setTechnicianVisibility } from "@/features/admin-technicians/actions";
import {
  DeleteTechnicianButton,
  TechnicianVisibilityButton,
} from "@/features/admin-technicians/components/technician-row-actions";
import { listAdminTechnicians } from "@/features/admin-technicians/queries";
import type { AdminTechnician } from "@/features/admin-technicians/types";
import { requirePermission } from "@/features/auth/session";
import { formatMobile } from "@/features/technicians/contact";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatNumber } from "@/lib/utils/format";

export const metadata: Metadata = { title: "إدارة الفنيين" };

function TechnicianRow({ technician }: { technician: AdminTechnician }) {
  const visible = technician.isPublished && technician.isActive;
  return (
    <Card className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h2 className="text-lg font-bold break-words">
          <Link href={`/admin/technicians/${technician.id}`} className="underline-offset-4 hover:underline">
            {technician.name}
          </Link>
        </h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          {technician.accountLink.email && (
            <>
              <dt className="text-muted-foreground">إيميل الحساب</dt>
              <dd className="break-all">
                <bdi dir="ltr">{technician.accountLink.email}</bdi>
              </dd>
            </>
          )}
          <dt className="text-muted-foreground">الهاتف</dt>
          <dd dir="ltr" className="text-end">
            {formatMobile(technician.phone)}
          </dd>
          <dt className="text-muted-foreground">التخصصات</dt>
          <dd>{technician.specialties.join("، ")}</dd>
          <dt className="text-muted-foreground">المناطق</dt>
          <dd>{technician.serviceAreas.join("، ")}</dd>
          <dt className="text-muted-foreground">الترتيب</dt>
          <dd>{formatNumber(technician.sortOrder)}</dd>
          <dt className="text-muted-foreground">آخر تحديث</dt>
          <dd>{formatDate(new Date(technician.updatedAt))}</dd>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Badge variant={technician.isPublished ? "success" : "outline"}>
            {technician.isPublished ? "منشور" : "مخفي"}
          </Badge>
          {technician.accountLink.status === "linked" ? (
            <Badge variant="success">مربوط بحساب</Badge>
          ) : technician.accountLink.status === "pending" ? (
            <Badge variant="notice">في انتظار تسجيل الفني</Badge>
          ) : (
            <Badge variant="outline">من غير حساب</Badge>
          )}
          <Badge variant={technician.isActive ? "success" : "outline"}>
            {technician.isActive ? "مفعّل" : "معطّل"}
          </Badge>
          {!visible && <Badge variant="outline">غير ظاهر للزوار</Badge>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 sm:flex-col">
        <Button asChild variant="secondary" size="sm">
          <Link href={`/admin/technicians/${technician.id}`}>تعديل</Link>
        </Button>
        {visible && (
          <Button asChild variant="ghost" size="sm">
            <Link href={`/technicians/${technician.slug}`}>عرض في الموقع</Link>
          </Button>
        )}
        <TechnicianVisibilityButton
          action={setTechnicianVisibility.bind(null, technician.id, !technician.isPublished)}
          technicianName={technician.name}
          isPublished={technician.isPublished}
          isActive={technician.isActive}
        />
        <DeleteTechnicianButton
          action={deleteTechnician.bind(null, technician.id)}
          technicianName={technician.name}
          isPublished={technician.isPublished}
        />
      </div>
    </Card>
  );
}

export default async function AdminTechniciansPage({ searchParams }: PageProps<"/admin/technicians">) {
  await requirePermission("technicians:manage", "/admin");
  const params = await searchParams;
  const deleted = params.deleted === "1";
  const hidden = params.hidden === "1";
  const shown = params.shown === "1";

  let technicians: AdminTechnician[] | null = null;
  try {
    technicians = await listAdminTechnicians(await createClient());
  } catch (error) {
    unstable_rethrow(error);
    console.error("[admin-technicians] Could not load the technician list", error);
  }

  return (
    <PageMain>
      <PageHeader title="إدارة الفنيين" description="أضف الفنيين من هنا على طول: حساب الفني يتربط فورًا لو مسجل، أو يتحفظ إيميله ويتربط تلقائيًا أول ما يسجل." />
      <Container className="flex flex-col gap-6 py-10">
        {deleted && (
          <p role="status" className="rounded-md border border-primary p-3 font-bold text-primary">
            تم حذف الفني نهائيًا.
          </p>
        )}
        {hidden && (
          <p role="status" className="rounded-md border border-primary p-3 font-bold text-primary">
            تم إخفاء الفني من العرض، وبياناته محفوظة هنا.
          </p>
        )}
        {shown && (
          <p role="status" className="rounded-md border border-primary p-3 font-bold text-primary">
            تم إظهار الفني في العرض.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-sm text-muted-foreground">
            {technicians ? `عدد الفنيين: ${formatNumber(technicians.length)}` : ""}
          </p>
          <Button asChild size="lg">
            <Link href="/admin/technicians/new">
              <Plus aria-hidden="true" />
              إضافة فني
            </Link>
          </Button>
        </div>

        {technicians === null ? (
          <EmptyState
            icon={TriangleAlert}
            title="تعذر تحميل الفنيين"
            description="حدث خطأ أثناء قراءة البيانات. أعد تحميل الصفحة بعد قليل."
          >
            <Button asChild variant="outline">
              <Link href="/admin/technicians">إعادة المحاولة</Link>
            </Button>
          </EmptyState>
        ) : technicians.length === 0 ? (
          <EmptyState
            icon={Wrench}
            title="لم تُضف فنيين بعد"
            description="ابدأ بإضافة أول فني ببياناته وإيميله، وحسابه هيتربط من نفس الخطوة."
          >
            <Button asChild>
              <Link href="/admin/technicians/new">إضافة أول فني</Link>
            </Button>
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-3">
            {technicians.map((technician) => (
              <li key={technician.id}>
                <TechnicianRow technician={technician} />
              </li>
            ))}
          </ul>
        )}
      </Container>
    </PageMain>
  );
}
