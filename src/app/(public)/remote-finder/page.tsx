import type { Metadata } from "next";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { PageHeader } from "@/components/shared/page-header";
import { RemoteFinder } from "@/features/products/components/remote-finder";
import { getProducts } from "@/features/products/data";

export const metadata: Metadata = {
  title: "اعثر على الريموت المتوافق",
  description:
    "ريموت الشاشة أو الرسيفر ضاع أو عطل؟ اختار نوع الجهاز والماركة والموديل، ومحل أبو كريم في الحسينية يرشّح لك الريموت البديل المتوافق.",
  alternates: { canonical: "/remote-finder" },
};

export default async function RemoteFinderPage() {
  const products = await getProducts();
  return (
    <PageMain>
      <PageHeader
        eyebrow="Smart Remote Finder"
        title="اعثر على الريموت المتوافق"
        description="اختار نوع الجهاز والماركة، وهنرشّح لك الريموت البديل اللي غالبًا يشتغل عليه."
      />
      <Container className="py-8 sm:py-12">
        <RemoteFinder products={products} />
      </Container>
    </PageMain>
  );
}
