import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { createProduct } from "@/features/admin-products/actions";
import { ProductForm } from "@/features/admin-products/components/product-form";
import { listCategories } from "@/features/admin-products/queries";
import type { ProductFormValues } from "@/features/admin-products/schema";
import { requirePermission } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "إضافة منتج" };

const emptyValues: ProductFormValues = {
  name: "",
  slug: "",
  categoryId: "",
  description: "",
  price: "",
  availability: "on_request",
  status: "draft",
};

export default async function NewProductPage() {
  await requirePermission("catalog:manage", "/admin");
  const categories = (await listCategories(await createClient())).filter((category) => category.isActive);

  return (
    <PageMain>
      <PageHeader title="إضافة منتج" description="المنتج الجديد مسودة حتى تنشره. ترفع صوره بعد حفظه." />
      <Container className="max-w-2xl py-10">
        <Card className="p-5 sm:p-6">
          <ProductForm mode="create" action={createProduct} categories={categories} defaults={emptyValues} />
        </Card>
        <Button asChild variant="ghost" className="mt-4">
          <Link href="/admin/products">العودة إلى المنتجات</Link>
        </Button>
      </Container>
    </PageMain>
  );
}
