import { ImageOff, PackageSearch, Plus, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { PriceText } from "@/components/shared/price-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { deleteProduct } from "@/features/admin-products/actions";
import { DeleteProductButton } from "@/features/admin-products/components/delete-product-button";
import { ADMIN_PAGE_SIZE, adminProductsHref, parseAdminFilters } from "@/features/admin-products/filters";
import {
  type AdminCategory,
  type AdminProductRow,
  listAdminProducts,
  listCategories,
} from "@/features/admin-products/queries";
import { requirePermission } from "@/features/auth/session";
import { availabilityTone, formatAvailability } from "@/features/products/labels";
import { productAvailabilities } from "@/features/products/types";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate, formatNumber } from "@/lib/utils/format";

export const metadata: Metadata = { title: "إدارة المنتجات" };

function ProductRow({ product }: { product: AdminProductRow }) {
  return (
    <Card className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
      <div className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
        {product.thumbnail ? (
          <Image src={product.thumbnail} alt="" fill unoptimized className="object-contain p-1" />
        ) : (
          <>
            <ImageOff aria-hidden="true" className="size-6 text-muted-foreground" />
            <span className="sr-only">لا توجد صورة</span>
          </>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h2 className="text-lg font-bold break-words">
          <Link href={`/admin/products/${product.id}`} className="underline-offset-4 hover:underline">
            {product.name}
          </Link>
        </h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">القسم</dt>
          <dd>{product.categoryName}</dd>
          <dt className="text-muted-foreground">السعر</dt>
          <dd>
            {product.pricePiasters === null ? (
              "بدون سعر"
            ) : (
              <PriceText>{formatCurrency(product.pricePiasters / 100)}</PriceText>
            )}
          </dd>
          <dt className="text-muted-foreground">آخر تحديث</dt>
          <dd>{formatDate(new Date(product.updatedAt))}</dd>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Badge variant={product.isPublished ? "success" : "outline"}>
            {product.isPublished ? "منشور" : "مسودة"}
          </Badge>
          <Badge variant={availabilityTone(product.availability)}>{formatAvailability(product.availability)}</Badge>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 sm:flex-col">
        <Button asChild variant="secondary" size="sm">
          <Link href={`/admin/products/${product.id}`}>تعديل</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link href={`/admin/products/${product.id}#images`}>الصور</Link>
        </Button>
        {product.isPublished && (
          <Button asChild variant="ghost" size="sm">
            <Link href={`/products/${product.slug}`}>عرض في المتجر</Link>
          </Button>
        )}
        <DeleteProductButton
          action={deleteProduct.bind(null, product.id)}
          productName={product.name}
          isPublished={product.isPublished}
        />
      </div>
    </Card>
  );
}

export default async function AdminProductsPage({
  searchParams,
}: PageProps<"/admin/products">) {
  // Same check as every protected page; `catalog:manage` is an active admin only.
  await requirePermission("catalog:manage", "/admin");

  const raw = await searchParams;
  const filters = parseAdminFilters(raw);
  const deleted = raw.deleted === "1";

  let categories: AdminCategory[] = [];
  let result: Awaited<ReturnType<typeof listAdminProducts>> | null = null;
  try {
    const db = await createClient();
    categories = await listCategories(db);
    result = await listAdminProducts(db, filters, categories);
  } catch (error) {
    unstable_rethrow(error);
    console.error("[admin-products] Could not load the product list", error);
  }

  const filtered =
    Boolean(filters.q) || Boolean(filters.category) || filters.status !== "all" || filters.availability !== "all";
  const pages = result ? Math.max(1, Math.ceil(result.total / ADMIN_PAGE_SIZE)) : 1;

  return (
    <PageMain>
      <PageHeader title="إدارة المنتجات" description="أضف المنتجات وعدّلها وأدر صورها وأسعارها." />
      <Container className="flex flex-col gap-6 py-10">
        {deleted && (
          <p role="status" className="rounded-md border border-primary p-3 font-bold text-primary">
            تم حذف المنتج نهائيًا.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-sm text-muted-foreground">
            {result ? `عدد المنتجات: ${formatNumber(result.total)}` : ""}
          </p>
          <Button asChild size="lg">
            <Link href="/admin/products/new">
              <Plus aria-hidden="true" />
              إضافة منتج
            </Link>
          </Button>
        </div>

        <form method="get" action="/admin/products" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="flex flex-col gap-1 lg:col-span-2">
            <Label htmlFor="filter-q">بحث بالاسم</Label>
            <Input id="filter-q" name="q" type="search" defaultValue={filters.q} maxLength={80} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="filter-category">القسم</Label>
            <Select id="filter-category" name="category" defaultValue={filters.category ?? ""}>
              <option value="">كل الأقسام</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="filter-status">حالة النشر</Label>
            <Select id="filter-status" name="status" defaultValue={filters.status}>
              <option value="all">الكل</option>
              <option value="published">منشور</option>
              <option value="draft">مسودة</option>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="filter-availability">التوفر</Label>
            <Select id="filter-availability" name="availability" defaultValue={filters.availability}>
              <option value="all">الكل</option>
              {productAvailabilities.map((availability) => (
                <option key={availability} value={availability}>
                  {formatAvailability(availability)}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-5">
            <Button type="submit" variant="secondary">
              تطبيق
            </Button>
            {filtered && (
              <Button asChild variant="ghost">
                <Link href="/admin/products">مسح التصفية</Link>
              </Button>
            )}
          </div>
        </form>

        {result === null ? (
          <EmptyState
            icon={TriangleAlert}
            title="تعذر تحميل المنتجات"
            description="حدث خطأ أثناء قراءة البيانات. أعد تحميل الصفحة بعد قليل."
          >
            <Button asChild variant="outline">
              <Link href={adminProductsHref(filters)}>إعادة المحاولة</Link>
            </Button>
          </EmptyState>
        ) : result.rows.length === 0 ? (
          filtered ? (
            <EmptyState
              icon={PackageSearch}
              title="لا توجد منتجات مطابقة"
              description="جرّب كلمة أخرى أو غيّر التصفية."
            >
              <Button asChild variant="outline">
                <Link href="/admin/products">مسح التصفية</Link>
              </Button>
            </EmptyState>
          ) : (
            <EmptyState
              icon={PackageSearch}
              title="لم تُضف منتجات بعد"
              description="ابدأ بإضافة أول منتج، ثم ارفع صوره وانشره ليظهر في المتجر."
            >
              <Button asChild>
                <Link href="/admin/products/new">إضافة أول منتج</Link>
              </Button>
            </EmptyState>
          )
        ) : (
          <ul className="flex flex-col gap-3">
            {result.rows.map((product) => (
              <li key={product.id}>
                <ProductRow product={product} />
              </li>
            ))}
          </ul>
        )}

        {result && pages > 1 && (
          <nav aria-label="صفحات المنتجات" className="flex items-center justify-between gap-3">
            {filters.page > 1 ? (
              <Button asChild variant="outline">
                <Link href={adminProductsHref({ ...filters, page: filters.page - 1 })}>السابق</Link>
              </Button>
            ) : (
              <span />
            )}
            <span className="text-sm text-muted-foreground">
              صفحة {formatNumber(filters.page)} من {formatNumber(pages)}
            </span>
            {filters.page < pages ? (
              <Button asChild variant="outline">
                <Link href={adminProductsHref({ ...filters, page: filters.page + 1 })}>التالي</Link>
              </Button>
            ) : (
              <span />
            )}
          </nav>
        )}
      </Container>
    </PageMain>
  );
}
