import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  abandonTechnicianPhotoUpload,
  deleteTechnician,
  deleteTechnicianPhoto,
  finalizeTechnicianPhotoUpload,
  requestTechnicianPhotoUpload,
  updateTechnician,
} from "@/features/admin-technicians/actions";
import { DeleteTechnicianButton } from "@/features/admin-technicians/components/technician-row-actions";
import { TechnicianForm } from "@/features/admin-technicians/components/technician-form";
import { TechnicianPhotoManager } from "@/features/admin-technicians/components/technician-photo-manager";
import { getAdminTechnician } from "@/features/admin-technicians/queries";
import { type TechnicianFormValues, tagsToInput } from "@/features/admin-technicians/schema";
import { requirePermission } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "تعديل فني" };

export default async function EditTechnicianPage({
  params,
  searchParams,
}: PageProps<"/admin/technicians/[id]">) {
  await requirePermission("technicians:manage", "/admin");

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const technician = await getAdminTechnician(await createClient(), id);
  if (!technician) notFound();

  const defaults: TechnicianFormValues = {
    name: technician.name,
    slug: technician.slug,
    email: technician.accountLink.email ?? "",
    phone: technician.phone,
    whatsapp: technician.whatsapp ?? "",
    description: technician.description ?? "",
    specialties: tagsToInput(technician.specialties),
    serviceAreas: tagsToInput(technician.serviceAreas),
    sortOrder: String(technician.sortOrder),
    status: technician.isPublished ? "published" : "draft",
    active: technician.isActive ? "active" : "inactive",
  };
  const query = await searchParams;
  const created = query.created === "1";
  const createdLink = query.link;
  const photoFailed = query.photo === "failed";
  const fromDirectory = query.from === "technicians";
  const visible = technician.isPublished && technician.isActive;

  return (
    <PageMain>
      <PageHeader title="تعديل فني" description={technician.name} />
      <Container className="flex max-w-3xl flex-col gap-8 py-10">
        {created && (
          <p role="status" className="rounded-md border border-primary p-3 font-bold text-primary">
            {createdLink === "linked"
              ? "تمت إضافة الفني وربط حسابه، وبقى دوره فني على طول."
              : createdLink === "pending"
                ? "تمت إضافة الفني، وإيميله محفوظ كربط معلّق: لسه مفيش حساب مؤكد بالإيميل ده. أول ما الفني يسجل بنفس الإيميل ويأكده (الدخول بجوجل بيأكد على طول) هيتربط تلقائيًا وياخد دور فني من غير أي خطوة منك. لو هو مسجل أصلًا، اتأكد إن الإيميل مكتوب هنا زي إيميل تسجيله بالظبط."
                : "تمت إضافة الفني من غير حساب. تقدر تضيف إيميله من بيانات الفني تحت في أي وقت عشان يتربط بحسابه."}
            {photoFailed && " بس الصورة ما اترفعتش، ارفعها من قسم «صورة الفني» تحت."}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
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
          {visible ? (
            <Button asChild variant="link" className="px-0">
              <Link href={`/technicians/${technician.slug}`}>عرض في الموقع</Link>
            </Button>
          ) : (
            <span className="text-sm text-muted-foreground">غير ظاهر للزوار (يظهر المنشور والمفعّل فقط)</span>
          )}
          <Button asChild variant="ghost" className="ms-auto">
            <Link href={fromDirectory ? "/technicians" : "/admin/technicians"}>
              {fromDirectory ? "العودة إلى صفحة الفنيين" : "العودة إلى الفنيين"}
            </Link>
          </Button>
        </div>

        <section aria-labelledby="details-title">
          <h2 id="details-title" className="text-section mb-4">
            بيانات الفني
          </h2>
          <Card className="p-5 sm:p-6">
            <TechnicianForm
              key={technician.id}
              mode="edit"
              action={updateTechnician.bind(null, technician.id)}
              defaults={defaults}
              accountLink={technician.accountLink}
            />
          </Card>
        </section>

        <section aria-labelledby="photo-title">
          <h2 id="photo-title" className="text-section mb-4">
            صورة الفني
          </h2>
          <Card className="p-5 sm:p-6">
            <TechnicianPhotoManager
              technicianName={technician.name}
              photoUrl={technician.photoUrl}
              request={requestTechnicianPhotoUpload.bind(null, technician.id)}
              finalize={finalizeTechnicianPhotoUpload.bind(null, technician.id)}
              abandon={abandonTechnicianPhotoUpload.bind(null, technician.id)}
              remove={deleteTechnicianPhoto.bind(null, technician.id)}
            />
          </Card>
        </section>

        <section aria-labelledby="danger-title">
          <h2 id="danger-title" className="text-section mb-4">
            حذف الفني
          </h2>
          <Card className="flex flex-col items-start gap-3 p-5 sm:p-6">
            <p className="text-muted-foreground">
              الحذف نهائي ويمسح الفني بصورته، ولا يمكن التراجع عنه.
              {technician.isPublished
                ? " الفني منشور، فسيختفي من دليل الفنيين فور حذفه. ولإخفائه مؤقتًا فقط استخدم «إخفاء من العرض» في قائمة الفنيين."
                : " ولإخفائه مؤقتًا فقط أبقه «مخفي» كما هو."}
            </p>
            <DeleteTechnicianButton
              action={deleteTechnician.bind(null, technician.id)}
              technicianName={technician.name}
              isPublished={technician.isPublished}
              triggerLabel="حذف الفني"
            />
          </Card>
        </section>
      </Container>
    </PageMain>
  );
}
