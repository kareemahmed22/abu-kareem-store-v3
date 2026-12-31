import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  deleteProduct,
  updateProduct,
  abandonImageUpload,
  finalizeImageUpload,
  requestImageUpload,
  updateProductImages,
} from "@/features/admin-products/actions";
import { DeleteProductButton } from "@/features/admin-products/components/delete-product-button";
import { ImageManager } from "@/features/admin-products/components/image-manager";
import { ProductForm } from "@/features/admin-products/components/product-form";
import { getAdminProduct, listCategories } from "@/features/admin-products/queries";
import { piastersToInput, type ProductFormValues } from "@/features/admin-products/schema";
import { requirePermission } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "تعديل منتج" };

export default async function EditProductPage({
  params,
  searchParams,
}: PageProps<"/admin/products/[id]">) {
  await requirePermission("catalog:manage", "/admin");

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const db = await createClient();
  const [product, allCategories] = await Promise.all([getAdminProduct(db, id), listCategories(db)]);
  if (!product) notFound();

  // The product's current category stays selectable even if it was deactivated.
  const categories = allCategories.filter(
    (category) => category.isActive || category.id === product.categoryId,
  );
  const defaults: ProductFormValues = {
    name: product.name,
    slug: product.slug,
    categoryId: product.categoryId,
    description: product.description ?? "",
    price: piastersToInput(product.pricePiasters),
    availability: product.availability,
    status: product.isPublished ? "published" : "draft",
  };
  const created = (await searchParams).created === "1";

  return (
    <PageMain>
      <PageHeader title="تعديل منتج" description={product.name} />
      <Container className="flex max-w-3xl flex-col gap-8 py-10">
        {created && (
          <p role="status" className="rounded-md border border-primary p-3 font-bold text-primary">
            تمت إضافة المنتج. يمكنك الآن رفع صوره من القسم أدناه.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Badge variant={product.isPublished ? "success" : "outline"}>
            {product.isPublished ? "منشور" : "مسودة"}
          </Badge>
          {product.isPublished && (
            <Button asChild variant="link" className="px-0">
              <Link href={`/products/${product.slug}`}>عرض في المتجر</Link>
            </Button>
          )}
          <Button asChild variant="ghost" className="ms-auto">
            <Link href="/admin/products">العودة إلى المنتجات</Link>
          </Button>
        </div>

        <section aria-labelledby="details-title">
          <h2 id="details-title" className="text-section mb-4">
            بيانات المنتج
          </h2>
          <Card className="p-5 sm:p-6">
            <ProductForm
              key={product.id}
              mode="edit"
              action={updateProduct.bind(null, product.id)}
              categories={categories}
              defaults={defaults}
            />
          </Card>
        </section>

        <section id="images" aria-labelledby="images-title" className="scroll-mt-4">
          <h2 id="images-title" className="text-section mb-4">
            صور المنتج
          </h2>
          <Card className="p-5 sm:p-6">
            <ImageManager
              productName={product.name}
              images={product.images}
              action={updateProductImages.bind(null, product.id)}
              upload={{
                request: requestImageUpload.bind(null, product.id),
                finalize: finalizeImageUpload.bind(null, product.id),
                abandon: abandonImageUpload.bind(null, product.id),
              }}
            />
          </Card>
        </section>

        <section aria-labelledby="danger-title">
          <h2 id="danger-title" className="text-section mb-4">
            حذف المنتج
          </h2>
          <Card className="flex flex-col items-start gap-3 p-5 sm:p-6">
            <p className="text-muted-foreground">
              الحذف نهائي ويمسح المنتج بصوره، ولا يمكن التراجع عنه.
              {product.isPublished
                ? " المنتج منشور، فسيختفي من المتجر فور حذفه. ولإخفائه مؤقتًا فقط اجعل حالة النشر «مسودة»."
                : " ولإخفائه مؤقتًا فقط أبقه «مسودة» كما هو."}
            </p>
            <DeleteProductButton
              action={deleteProduct.bind(null, product.id)}
              productName={product.name}
              isPublished={product.isPublished}
              triggerLabel="حذف المنتج"
            />
          </Card>
        </section>
      </Container>
    </PageMain>
  );
}
