import type { Metadata } from "next";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { SectionHeading } from "@/components/shared/section-heading";
import { CompareView } from "@/features/products/components/compare-view";
import { getProducts } from "@/features/products/data";

export const metadata: Metadata = {
  title: "مقارنة المنتجات",
  description: "حط أجهزة محل أبو كريم جنب بعض وقارن السعر والمواصفات والمميزات والعيوب.",
  alternates: { canonical: "/compare" },
};

export default async function ComparePage() {
  const products = await getProducts();
  return (
    <PageMain>
      <Container className="py-8 sm:py-12">
        <SectionHeading
          id="compare-title"
          eyebrow="مقارنة المنتجات"
          title="قارن واختار على مهلك"
          description="حط الأجهزة جنب بعض وشوف السعر والمواصفات والمميزات والعيوب، واللي يناسبك اطلبه واتساب."
        />
        <div className="mt-6">
          <CompareView products={products} />
        </div>
      </Container>
    </PageMain>
  );
}
