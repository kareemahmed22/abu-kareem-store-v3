import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { createTechnician } from "@/features/admin-technicians/actions";
import { TechnicianForm } from "@/features/admin-technicians/components/technician-form";
import type { TechnicianFormValues } from "@/features/admin-technicians/schema";
import { requirePermission } from "@/features/auth/session";

export const metadata: Metadata = { title: "إضافة فني" };

const emptyValues: TechnicianFormValues = {
  name: "",
  slug: "",
  phone: "",
  whatsapp: "",
  description: "",
  specialties: "",
  serviceAreas: "",
  sortOrder: "0",
  status: "draft",
  active: "active",
};

export default async function NewTechnicianPage() {
  await requirePermission("technicians:manage", "/admin");
  return (
    <PageMain>
      <PageHeader title="إضافة فني" description="الفني الجديد مسودة حتى تنشره." />
      <Container className="max-w-2xl py-10">
        <Card className="p-5 sm:p-6">
          <TechnicianForm mode="create" action={createTechnician} defaults={emptyValues} />
        </Card>
        <Button asChild variant="ghost" className="mt-4">
          <Link href="/admin/technicians">العودة إلى الفنيين</Link>
        </Button>
      </Container>
    </PageMain>
  );
}
