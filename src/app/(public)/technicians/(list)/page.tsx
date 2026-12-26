import { Wrench } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { TechnicianCard } from "@/features/technicians/components/technician-card";
import { getTechnicians } from "@/features/technicians/data";
import { shopWhatsappHref } from "@/lib/whatsapp";
import { formatNumber } from "@/lib/utils/format";

const description =
  "فنيين تركيب وصيانة الدش والرسيفرات في محل أبو كريم بالحسينية، الشرقية: تخصصاتهم والمناطق اللي بيخدموها وأرقام التواصل.";

export const metadata: Metadata = {
  title: "فنيين تركيب وصيانة الدش",
  description,
  alternates: { canonical: "/technicians" },
};

export default async function TechniciansPage() {
  const technicians = await getTechnicians();
  const chat = shopWhatsappHref("أهلًا محل أبو كريم، محتاج فني تركيب أو صيانة عندي.");

  return (
    <PageMain>
      <PageHeader eyebrow="فريق أبو كريم" title="الفنيين" description={description} />
      <Container className="flex flex-col gap-5 py-8 sm:py-12">
        {technicians.length > 0 ? (
          <>
            <p role="status" className="text-sm text-muted-foreground">
              عدد الفنيين المتاحين: {formatNumber(technicians.length)}
            </p>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {technicians.map((technician) => (
                <li key={technician.id}>
                  <TechnicianCard technician={technician} />
                </li>
              ))}
            </ul>
          </>
        ) : (
          <EmptyState
            icon={Wrench}
            title="لسه ما ضفناش فنيين هنا"
            description="كلمنا واتساب وقولنا الشغلانة إيه، وهنوصّلك بالفني المناسب."
          >
            <div className="flex flex-wrap justify-center gap-2">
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
