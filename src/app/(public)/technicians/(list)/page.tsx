import { Plus, ShieldCheck, Wrench } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { deleteTechnician, setTechnicianVisibility } from "@/features/admin-technicians/actions";
import { TechnicianCardAdminActions } from "@/features/admin-technicians/components/technician-card-admin-actions";
import { canManageTechnicians } from "@/features/auth/access";
import { getSessionState } from "@/features/auth/session";
import { TechnicianCard } from "@/features/technicians/components/technician-card";
import { getTechnicians, getTechniciansForManager } from "@/features/technicians/data";
import type { Technician } from "@/features/technicians/types";
import { shopWhatsappHref } from "@/lib/whatsapp";
import { formatNumber } from "@/lib/utils/format";

const description =
  "فنيين تركيب وصيانة الدش والرسيفرات في محل أبو كريم بالحسينية، الشرقية: تخصصاتهم والمناطق اللي بيخدموها وأرقام التواصل.";

export const metadata: Metadata = {
  title: "فنيين تركيب وصيانة الدش",
  description,
  alternates: { canonical: "/technicians" },
};

type ListedTechnician = Technician & { isPublished?: boolean; isActive?: boolean };

export default async function TechniciansPage({ searchParams }: PageProps<"/technicians">) {
  const [params, session] = await Promise.all([searchParams, getSessionState()]);
  // The shop owner (and manager) manage technicians from this same page:
  // every record shows, hidden ones included, with small admin controls.
  // Visitors, technicians and customers get the public directory only, and
  // the actions re-check `technicians:manage` on the server regardless.
  const canManage = canManageTechnicians(session);
  const technicians: ListedTechnician[] = canManage
    ? await getTechniciansForManager()
    : await getTechnicians();
  const visibleCount = technicians.filter(
    (technician) => technician.isPublished !== false && technician.isActive !== false,
  ).length;
  const chat = shopWhatsappHref("أهلًا محل أبو كريم، محتاج فني تركيب أو صيانة عندي.");

  const notice = !canManage
    ? null
    : params.deleted === "1"
      ? "تم حذف الفني نهائيًا."
      : params.hidden === "1"
        ? "تم إخفاء الفني من العرض، وبياناته محفوظة وتقدر تظهره تاني من كارته هنا."
        : params.shown === "1"
          ? "تم إظهار الفني في العرض."
          : null;

  return (
    <PageMain>
      <PageHeader eyebrow="فريق أبو كريم" title="الفنيين" description={description} />
      <Container className="flex flex-col gap-5 py-8 sm:py-12">
        {notice && (
          <p role="status" className="rounded-md border border-primary p-3 font-bold text-primary">
            {notice}
          </p>
        )}

        {(canManage || technicians.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="text-sm text-muted-foreground">
              {canManage
                ? `عدد الفنيين: ${formatNumber(technicians.length)} (الظاهر للزوار: ${formatNumber(visibleCount)})`
                : `عدد الفنيين المتاحين: ${formatNumber(technicians.length)}`}
            </p>
            {canManage && (
              <Button asChild size="lg">
                <Link href="/admin/technicians/new?from=technicians">
                  <Plus aria-hidden="true" />
                  إضافة فني
                </Link>
              </Button>
            )}
          </div>
        )}

        {canManage && (
          <p className="flex items-center gap-2 text-sm font-bold text-muted-foreground">
            <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-primary" />
            وضع الإدارة: أزرار التعديل والإخفاء والحذف ظاهرة لك بس، والزوار مش شايفينها.
          </p>
        )}

        {technicians.length > 0 ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {technicians.map((technician) => {
              const isPublished = technician.isPublished ?? true;
              const isActive = technician.isActive ?? true;
              const adminStatus =
                canManage && (!isPublished || !isActive)
                  ? !isActive
                    ? "معطّل — غير ظاهر للزوار"
                    : "مخفي من العرض"
                  : undefined;
              return (
                <li key={technician.id}>
                  <TechnicianCard
                    technician={technician}
                    adminStatus={adminStatus}
                    adminActions={
                      canManage ? (
                        <TechnicianCardAdminActions
                          technicianId={technician.id}
                          technicianName={technician.name}
                          isPublished={isPublished}
                          isActive={isActive}
                          visibilityAction={setTechnicianVisibility.bind(
                            null,
                            technician.id,
                            !isPublished,
                          )}
                          deleteAction={deleteTechnician.bind(null, technician.id)}
                        />
                      ) : undefined
                    }
                  />
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon={Wrench}
            title="لسه ما ضفناش فنيين هنا"
            description="كلمنا واتساب وقولنا الشغلانة إيه، وهنوصّلك بالفني المناسب."
          >
            <div className="flex flex-wrap justify-center gap-2">
              {canManage && (
                <Button asChild>
                  <Link href="/admin/technicians/new?from=technicians">
                    <Plus aria-hidden="true" />
                    إضافة أول فني
                  </Link>
                </Button>
              )}
              {chat && (
                <Button asChild variant="whatsapp">
                  <a href={chat} target="_blank" rel="noreferrer">
                    اطلب فني على واتساب
                  </a>
                </Button>
              )}
              <Button asChild variant="outline">
                <Link href="/contact">تواصل معانا</Link>
              </Button>
            </div>
          </EmptyState>
        )}
      </Container>
    </PageMain>
  );
}
