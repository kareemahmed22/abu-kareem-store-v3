import { Radio, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { PageHeader } from "@/components/shared/page-header";
import { ProductExplorer } from "@/features/products/components/product-explorer";
import { getProducts } from "@/features/products/data";
import { parseProductQuery } from "@/features/products/query";

export const metadata: Metadata = {
  title: "رسيفرات وشاشات وأطباق دش",
  description:
    "منتجات محل أبو كريم في الحسينية، الشرقية: رسيفرات HD و4K، شاشات، أطباق دش وعدسات وريموتات وإكسسوارات. شوف المتاح واطلب على واتساب.",
  alternates: { canonical: "/products" },
};

export default async function ProductsPage({ searchParams }: PageProps<"/products">) {
  const query = parseProductQuery(await searchParams);
  const allProducts = await getProducts();

  return (
    <PageMain>
      <PageHeader
        eyebrow="منتجات المحل"
        title="كل المنتجات"
        description="اختار اللي يناسبك، وقارن بين الأجهزة، واطلب على واتساب."
      />
      <Container className="py-8 sm:py-12">
        <Link
          href="/finder"
          className="card-glass card-lift mb-6 flex min-h-16 items-center gap-3 rounded-2xl border border-signal/40 p-4 shadow-card"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-signal/40 bg-gradient-to-br from-[#0b2a4a] to-[#04162e] text-signal">
            <Sparkles aria-hidden="true" className="size-5" />
          </span>
          <span>
            <span className="block font-black">محتار؟ خلّينا نرشّح لك</span>
            <span className="block text-sm font-bold text-muted-foreground">
              جاوب 4 أسئلة سريعة عن احتياجك وميزانيتك، ونقولك الأنسب ليك.
            </span>
          </span>
        </Link>
        <Link
          href="/remote-finder"
          className="card-glass card-lift mb-6 flex min-h-16 items-center gap-3 rounded-2xl border border-signal/40 p-4 shadow-card"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-signal/40 bg-gradient-to-br from-[#0b2a4a] to-[#04162e] text-signal">
            <Radio aria-hidden="true" className="size-5" />
          </span>
          <span>
            <span className="block font-black">الريموت ضاع أو عطل؟</span>
            <span className="block text-sm font-bold text-muted-foreground">
              اختار نوع الجهاز والماركة، وهنرشّح لك الريموت البديل المتوافق.
            </span>
          </span>
        </Link>
        <Suspense>
          <ProductExplorer products={allProducts} initialQuery={query} />
        </Suspense>
      </Container>
    </PageMain>
  );
}
