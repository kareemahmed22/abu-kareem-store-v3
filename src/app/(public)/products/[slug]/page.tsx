import { PackageSearch } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionHeading } from "@/components/shared/section-heading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { categoryHref, getCategoryLabel } from "@/features/products/categories";
import { CompareToggle } from "@/features/products/components/compare";
import { OrderControls } from "@/features/products/components/order-controls";
import { ProductGallery } from "@/features/products/components/product-gallery";
import { ProductGrid } from "@/features/products/components/product-grid";
import { getProductBySlug, getRelatedProducts } from "@/features/products/data";
import { availabilityTone, formatAvailability, formatPrice } from "@/features/products/labels";
import { StockAlertForm } from "@/features/stock-alerts/components/stock-alert-form";
import { shopWhatsappHref } from "@/lib/whatsapp";

export async function generateMetadata({
  params,
}: PageProps<"/products/[slug]">): Promise<Metadata> {
  const product = await getProductBySlug((await params).slug);
  if (!product) notFound();

  return {
    title: product.name,
    description: product.description ?? `${product.name} من محل أبو كريم في الحسينية، الشرقية. اسأل عن السعر واطلب على واتساب.`,
    alternates: { canonical: `/products/${product.slug}` },
  };
}

export default async function ProductPage({ params }: PageProps<"/products/[slug]">) {
  const product = await getProductBySlug((await params).slug);
  if (!product) notFound();

  const related = await getRelatedProducts(product);
  const priceInquiry = shopWhatsappHref(
    `أهلًا محل أبو كريم، عاوز أعرف سعر «${product.name}».`,
  );
  const availabilityInquiry = shopWhatsappHref(
    `أهلًا محل أبو كريم، إمتى هيتوفر «${product.name}»؟`,
  );

  return (
    <PageMain>
      <Container className="py-8 sm:py-12">
        <nav aria-label="مسار الصفحة" className="mb-4">
          <ol className="flex flex-wrap items-center gap-2 text-sm">
            <li>
              <Link href="/products" className="inline-flex min-h-11 items-center underline">
                المنتجات
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link
                href={categoryHref(product.categoryId)}
                className="inline-flex min-h-11 items-center underline"
              >
                {getCategoryLabel(product.categoryId)}
              </Link>
            </li>
          </ol>
        </nav>

        <div className="grid gap-8 md:grid-cols-2">
          <ProductGallery key={product.slug} images={product.images} />
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{getCategoryLabel(product.categoryId)}</Badge>
              <Badge variant={availabilityTone(product.availability)}>
                {formatAvailability(product.availability)}
              </Badge>
              {product.isPlaceholder && <Badge variant="notice">منتج استرشادي</Badge>}
            </div>
            <h1 className="text-title">{product.name}</h1>
            <p className="text-4xl font-black text-primary">
              {formatPrice(product.pricePiasters)}
            </p>
            {product.description && (
              <div className="rounded-3xl border bg-card p-5 shadow-card">
                <h2 className="font-black">عن المنتج</h2>
                <p className="mt-1 max-w-prose text-muted-foreground">{product.description}</p>
              </div>
            )}
            {product.pricePiasters === null ? (
              priceInquiry && (
                <Button asChild size="lg" variant="whatsapp">
                  <a href={priceInquiry} target="_blank" rel="noreferrer">
                    اسأل عن سعره واتساب
                  </a>
                </Button>
              )
            ) : product.availability === "out_of_stock" ? (
              // Not orderable now, but still visible: ask when it will be back.
              availabilityInquiry && (
                <Button asChild size="lg" variant="whatsapp">
                  <a href={availabilityInquiry} target="_blank" rel="noreferrer">
                    اسأل إمتى هيتوفر
                  </a>
                </Button>
              )
            ) : (
              <OrderControls
                key={product.slug}
                productName={product.name}
                pricePiasters={product.pricePiasters}
              />
            )}
            {product.availability === "out_of_stock" && product.id && (
              <StockAlertForm productId={product.id} productName={product.name} />
            )}
            <div>
              <CompareToggle
                withLabel
                item={{ slug: product.slug, name: product.name, image: product.images[0]?.src }}
              />
            </div>
            {(product.specs?.length || product.pros?.length || product.cons?.length) ? (
              <div className="grid gap-4 sm:grid-cols-3">
                {product.specs?.length ? (
                  <div className="rounded-3xl border bg-card p-5 shadow-card">
                    <h2 className="font-black">المواصفات</h2>
                    <dl className="mt-2 space-y-1.5">
                      {product.specs.map((spec) => (
                        <div key={spec.label} className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">{spec.label}</dt>
                          <dd className="font-bold">{spec.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ) : null}
                {product.pros?.length ? (
                  <div className="rounded-3xl border bg-card p-5 shadow-card">
                    <h2 className="font-black">إيه الحلو فيه؟</h2>
                    <ul className="mt-2 list-disc space-y-1 ps-5">
                      {product.pros.map((item) => <li key={item}>{item}</li>)}
                    </ul>
                  </div>
                ) : null}
                {product.cons?.length ? (
                  <div className="rounded-3xl border bg-card p-5 shadow-card">
                    <h2 className="font-black">خد بالك من</h2>
                    <ul className="mt-2 list-disc space-y-1 ps-5">
                      {product.cons.map((item) => <li key={item}>{item}</li>)}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <section aria-labelledby="related-title" className="mt-14">
          <SectionHeading id="related-title" eyebrow="ممكن يعجبك كمان" title="من نفس القسم" />
          {related.length > 0 ? (
            <ProductGrid products={related} />
          ) : (
            <EmptyState
              icon={PackageSearch}
              title="مفيش منتجات تانية في القسم ده"
              description="شوف باقي الأقسام من صفحة المنتجات."
            />
          )}
        </section>
      </Container>
    </PageMain>
  );
}
