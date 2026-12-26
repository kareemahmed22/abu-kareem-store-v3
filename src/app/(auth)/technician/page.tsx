import { TriangleAlert, UserRoundCog } from "lucide-react";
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
import { TechnicianPhotoManager } from "@/features/admin-technicians/components/technician-photo-manager";
import { tagsToInput } from "@/features/admin-technicians/schema";
import { requirePermission } from "@/features/auth/session";
import {
  abandonOwnTechnicianPhotoUpload,
  deleteOwnTechnicianPhoto,
  finalizeOwnTechnicianPhotoUpload,
  requestOwnTechnicianPhotoUpload,
} from "@/features/technician-self/actions";
import { TechnicianSelfForm } from "@/features/technician-self/components/technician-self-form";
import { getOwnTechnician, technicianSelfMessages } from "@/features/technician-self/service";
import type { OwnTechnician } from "@/features/technician-self/types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "صفحة الفني" };

export default async function TechnicianPage() {
  const user = await requirePermission("technician:self", "/technician");

  let technician: OwnTechnician | null = null;
  let loadFailed = false;
  try {
    technician = await getOwnTechnician(await createClient(), user.id);
  } catch (error) {
    unstable_rethrow(error);
    console.error("[technician-self] Could not load the linked record", error);
    loadFailed = true;
  }

  if (loadFailed) {
    return (
      <PageMain>
        <PageHeader title="صفحة الفني" description="بياناتك وصورتك في دليل فنيين المحل." />
        <Container className="py-10">
          <EmptyState
            icon={TriangleAlert}
            title="تعذر تحميل بياناتك"
            description="حدث خطأ أثناء قراءة البيانات. أعد تحميل الصفحة بعد قليل."
          >
            <Button asChild variant="outline">
              <Link href="/technician">إعادة المحاولة</Link>
            </Button>
          </EmptyState>
        </Container>
      </PageMain>
    );
  }

  if (!technician) {
    return (
      <PageMain>
        <PageHeader title="صفحة الفني" description="بياناتك وصورتك في دليل فنيين المحل." />
        <Container className="py-10">
          <EmptyState
            icon={UserRoundCog}
            title="حسابك مش مربوط بسجل فني لسه"
            description={technicianSelfMessages.notLinked}
          >
            <Button asChild variant="outline">
              <Link href="/account">حسابي</Link>
            </Button>
          </EmptyState>
        </Container>
      </PageMain>
    );
  }

  const visible = technician.isPublished && technician.isActive;

  return (
    <PageMain>
      <PageHeader title="صفحة الفني" description={technician.name} />
      <Container className="flex max-w-3xl flex-col gap-8 py-10">
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant={technician.isPublished ? "success" : "outline"}>
            {technician.isPublished ? "منشور" : "مسودة"}
          </Badge>
          <Badge variant={technician.isActive ? "success" : "outline"}>
            {technician.isActive ? "مفعّل" : "معطّل"}
          </Badge>
          {visible ? (
            <Button asChild variant="link" className="px-0">
              <Link href={`/technicians/${technician.slug}`}>صفحتك في الموقع</Link>
            </Button>
          ) : (
            <span className="text-sm text-muted-foreground">
              غير ظاهر للزوار دلوقتي (يظهر المنشور والمفعّل فقط، والنشر عند المحل)
            </span>
          )}
        </div>

        <section aria-labelledby="technician-self-details-title">
          <h2 id="technician-self-details-title" className="text-section mb-4">
            بياناتي
          </h2>
          <Card className="p-5 sm:p-6">
            <TechnicianSelfForm
              key={technician.id}
              defaults={{
                name: technician.name,
                description: technician.description ?? "",
                specialties: tagsToInput(technician.specialties),
                serviceAreas: tagsToInput(technician.serviceAreas),
              }}
            />
          </Card>
        </section>

        <section aria-labelledby="technician-self-photo-title">
          <h2 id="technician-self-photo-title" className="text-section mb-4">
            صورتي
          </h2>
          <Card className="p-5 sm:p-6">
            <TechnicianPhotoManager
              technicianName={technician.name}
              photoUrl={technician.photoUrl}
              request={requestOwnTechnicianPhotoUpload}
              finalize={finalizeOwnTechnicianPhotoUpload}
              abandon={abandonOwnTechnicianPhotoUpload}
              remove={deleteOwnTechnicianPhoto}
            />
          </Card>
        </section>

        <section aria-labelledby="technician-self-shop-title">
          <h2 id="technician-self-shop-title" className="text-section mb-4">
            بيانات يديرها المحل
          </h2>
          <Card className="flex flex-col gap-3 p-5 sm:p-6">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted-foreground">رقم الهاتف</dt>
              <dd>
                <bdi dir="ltr">{technician.phone}</bdi>
              </dd>
              <dt className="text-muted-foreground">واتساب</dt>
              <dd>{technician.whatsapp ? <bdi dir="ltr">{technician.whatsapp}</bdi> : "—"}</dd>
              <dt className="text-muted-foreground">رابط الصفحة</dt>
              <dd>
                <bdi dir="ltr">/technicians/{technician.slug}</bdi>
              </dd>
            </dl>
            <p className="text-sm text-muted-foreground">
              رقم الهاتف والواتساب ورابط الصفحة والنشر والتفعيل يديرها المحل. لو عاوز تغيير
              في أي واحدة منها، كلم مالك المحل أو مديره.
            </p>
          </Card>
        </section>
      </Container>
    </PageMain>
  );
}
