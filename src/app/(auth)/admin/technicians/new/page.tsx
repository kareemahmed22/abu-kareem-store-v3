import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  abandonTechnicianPhotoUpload,
  createTechnician,
  finalizeTechnicianPhotoUpload,
  requestTechnicianPhotoUpload,
} from "@/features/admin-technicians/actions";
import { TechnicianForm } from "@/features/admin-technicians/components/technician-form";
import type { TechnicianFormValues } from "@/features/admin-technicians/schema";
import { requirePermission } from "@/features/auth/session";

export const metadata: Metadata = { title: "إضافة فني" };

const emptyValues: TechnicianFormValues = {
  name: "",
  slug: "",
  email: "",
  phone: "",
  whatsapp: "",
  description: "",
  specialties: "",
  serviceAreas: "",
  sortOrder: "0",
  status: "published",
  active: "active",
};

export default async function NewTechnicianPage({
  searchParams,
}: PageProps<"/admin/technicians/new">) {
  await requirePermission("technicians:manage", "/admin");
  const fromDirectory = (await searchParams).from === "technicians";
  return (
    <PageMain>
      <PageHeader title="إضافة فني" description="املى البيانات ودوس إضافة: السجل يتعمل، وحساب الفني يتربط فورًا لو مسجل، أو يتحفظ إيميله ويتربط تلقائيًا أول ما يسجل." />
      <Container className="max-w-2xl py-10">
        <Card className="p-5 sm:p-6">
          <TechnicianForm
            mode="create"
            action={createTechnician}
            defaults={emptyValues}
            photoActions={{
              request: requestTechnicianPhotoUpload,
              finalize: finalizeTechnicianPhotoUpload,
              abandon: abandonTechnicianPhotoUpload,
            }}
          />
        </Card>
        <Button asChild variant="ghost" className="mt-4">
          <Link href={fromDirectory ? "/technicians" : "/admin/technicians"}>
            {fromDirectory ? "العودة إلى صفحة الفنيين" : "العودة إلى الفنيين"}
          </Link>
        </Button>
      </Container>
    </PageMain>
  );
}
