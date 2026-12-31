import { Clock3, TriangleAlert, UserRoundCog } from "lucide-react";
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
import { requirePermission } from "@/features/auth/session";
import {
  abandonOwnTechnicianPhotoUpload,
  deleteOwnTechnicianPhoto,
  finalizeOwnTechnicianPhotoUpload,
  requestOwnTechnicianPhotoUpload,
} from "@/features/technician-self/actions";
import { TechnicianSelfForm } from "@/features/technician-self/components/technician-self-form";
import { getOwnTechnician, technicianSelfMessages } from "@/features/technician-self/service";
import { formatMobile } from "@/features/technicians/contact";
import { TechnicianAvatar } from "@/features/technicians/components/technician-avatar";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "صفحة الفني" };

export default async function TechnicianPage() {
  const user = await requirePermission("technician:self", "/technician");

  let technician: Awaited<ReturnType<typeof getOwnTechnician>> = null;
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
        <PageHeader title="صفحة الفني" description="صورتك ونبذتك ورقم تليفونك في دليل فنيين المحل." />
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
        <PageHeader title="صفحة الفني" description="صورتك ونبذتك ورقم تليفونك في دليل فنيين المحل." />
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
  const pending = technician.pendingChange;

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

        {pending && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-md border border-gold/60 p-3 font-bold text-gold"
          >
            <Clock3 aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            <span>
              عندك طلب تعديل في انتظار موافقة مالك المحل
              {pending.photoChange === "replace" && " (صورة جديدة)"}
              {pending.photoChange === "remove" && " (حذف الصورة)"}
              {pending.descriptionChanged && " (نبذة جديدة)"}
              {pending.phoneChanged && " (رقم تليفون جديد)"}
              . بياناتك الحالية لسه ظاهرة زي ما هي لحد ما يوافق، وتقدر تعدّل الطلب أو تلغيه من تحت.
            </span>
          </p>
        )}

        <section aria-labelledby="technician-self-details-title">
          <h2 id="technician-self-details-title" className="text-section mb-4">
            النبذة ورقم التليفون
          </h2>
          <Card className="p-5 sm:p-6">
            <TechnicianSelfForm
              key={technician.id}
              hasPendingChange={pending !== null}
              defaults={{
                description:
                  pending?.descriptionChanged
                    ? (pending.newDescription ?? "")
                    : (technician.description ?? ""),
                phone: pending?.phoneChanged && pending.newPhone ? pending.newPhone : technician.phone,
              }}
            />
          </Card>
        </section>

        <section aria-labelledby="technician-self-photo-title">
          <h2 id="technician-self-photo-title" className="text-section mb-4">
            صورتي
          </h2>
          <Card className="flex flex-col gap-4 p-5 sm:p-6">
            {pending?.photoChange === "replace" && (
              <div className="flex items-center gap-4 rounded-md border border-gold/60 p-3">
                <TechnicianAvatar name={technician.name} photoUrl={pending.newPhotoUrl} className="size-16" />
                <p className="text-sm font-bold text-gold">
                  دي الصورة الجديدة اللي في انتظار موافقة مالك المحل. الصورة الحالية لسه ظاهرة في الموقع.
                </p>
              </div>
            )}
            {pending?.photoChange === "remove" && (
              <p className="rounded-md border border-gold/60 p-3 text-sm font-bold text-gold">
                طلب حذف صورتك في انتظار موافقة مالك المحل، والصورة لسه ظاهرة لحد ما يوافق.
              </p>
            )}
            <TechnicianPhotoManager
              technicianName={technician.name}
              photoUrl={technician.photoUrl}
              note={
                technician.photoUrl
                  ? "دي صورتك الحالية الظاهرة في الموقع. أي صورة جديدة هترفعها هتروح لمالك المحل يوافق عليها الأول."
                  : "لسه مفيش صورة ظاهرة، وبيظهر أول حرف من اسمك بدلها. الصورة اللي هترفعها هتروح لمالك المحل يوافق عليها الأول."
              }
              deleteLabel="طلب حذف الصورة"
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
              <dt className="text-muted-foreground">الاسم</dt>
              <dd>{technician.name}</dd>
              <dt className="text-muted-foreground">التخصصات</dt>
              <dd>{technician.specialties.join("، ")}</dd>
              <dt className="text-muted-foreground">مناطق الخدمة</dt>
              <dd>{technician.serviceAreas.join("، ")}</dd>
              <dt className="text-muted-foreground">رقم التليفون الحالي</dt>
              <dd>
                <bdi dir="ltr">{formatMobile(technician.phone)}</bdi>
              </dd>
              <dt className="text-muted-foreground">واتساب</dt>
              <dd>{technician.whatsapp ? <bdi dir="ltr">{formatMobile(technician.whatsapp)}</bdi> : "—"}</dd>
              <dt className="text-muted-foreground">رابط الصفحة</dt>
              <dd>
                <bdi dir="ltr">/technicians/{technician.slug}</bdi>
              </dd>
            </dl>
            <p className="text-sm text-muted-foreground">
              الاسم والتخصصات ومناطق الخدمة والواتساب ورابط الصفحة والنشر والتفعيل يديرها المحل.
              اللي تقدر تعدّله بنفسك هو صورتك ونبذتك ورقم تليفونك، وكل تعديل بيظهر بعد موافقة مالك المحل.
            </p>
          </Card>
        </section>
      </Container>
    </PageMain>
  );
}
