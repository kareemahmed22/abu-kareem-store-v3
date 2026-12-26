import type { Metadata } from "next";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { ResetPasswordForm } from "@/features/auth/reset-password-form";

export const metadata: Metadata = { title: "تغيير كلمة المرور" };

export default function ResetPasswordPage() {
  return (
    <PageMain>
      <PageHeader title="تغيير كلمة المرور" description="اكتب كلمة مرور جديدة لحسابك في المحل." />
      <Container className="py-10 sm:py-14">
        <Card className="mx-auto max-w-md p-6">
          <ResetPasswordForm />
        </Card>
      </Container>
    </PageMain>
  );
}
