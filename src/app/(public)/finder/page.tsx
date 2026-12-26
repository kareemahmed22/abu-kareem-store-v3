import type { Metadata } from "next";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { PageHeader } from "@/components/shared/page-header";
import { DeviceFinder } from "@/features/products/components/device-finder";
import { getProducts } from "@/features/products/data";

export const metadata: Metadata = {
  title: "اعثر على الجهاز المناسب",
  description:
    "جاوب 4 أسئلة بسيطة عن احتياجك وميزانيتك، ومحل أبو كريم يرشّح لك الرسيفر أو الشاشة أو الطبق المناسب ليك.",
  alternates: { canonical: "/finder" },
};

export default async function FinderPage() {
  const products = await getProducts();
  return (
    <PageMain>
      <PageHeader
        eyebrow="اختيار على مقاسك"
        title="اعثر على الجهاز المناسب"
        description="جاوب 4 أسئلة بسيطة، ونرشّح لك الأنسب لاحتياجك وميزانيتك ونقولك ليه."
      />
      <Container className="py-8 sm:py-12">
        <DeviceFinder products={products} />
      </Container>
    </PageMain>
  );
}
