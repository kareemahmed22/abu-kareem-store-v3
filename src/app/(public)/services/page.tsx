import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requestServiceHref } from "@/config/navigation";
import { ServiceList } from "@/features/services/components/service-card";
import { pricingNote } from "@/features/services/services";

export const metadata: Metadata = {
  title: "تركيب دش وضبط إشارة وصيانة رسيفر",
  description:
    "خدمات محل أبو كريم في قهبونة ومركز الحسينية: تركيب أطباق الدش، ضبط الإشارة، صيانة وتحديث الرسيفرات، وفني ييجي لحد عندك.",
  alternates: { canonical: "/services" },
};

export default function ServicesPage() {
  return (
    <PageMain>
      <PageHeader
        eyebrow="تركيب وصيانة"
        title="خدماتنا"
        description="تركيب أطباق وضبط إشارة وصيانة وتحديث رسيفر، وفني ييجي لحد عندك."
      />
      <Container className="flex flex-col gap-6 py-8 sm:py-12">
        <ServiceList headingLevel="h2" />
        <Card className="theme-dark bg-signal-arcs flex flex-col items-start justify-between gap-4 p-6 text-foreground sm:p-8 md:flex-row md:items-center">
          <div>
            <h2 className="text-xl font-black">السعر بيتحدد إزاي؟</h2>
            <p className="mt-1 max-w-xl text-muted-foreground">{pricingNote}</p>
          </div>
          <Button asChild size="lg" variant="signal">
            <Link href={requestServiceHref}>اطلب خدمة دلوقتي</Link>
          </Button>
        </Card>
      </Container>
    </PageMain>
  );
}
