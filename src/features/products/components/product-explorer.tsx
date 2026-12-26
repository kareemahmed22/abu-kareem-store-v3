"use client";

import { PackageSearch, Search, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { formatNumber } from "@/lib/utils/format";

import { productCategories } from "../categories";
import {
  applyProductQuery,
  availabilityOptions,
  parseProductQuery,
  type ProductQuery,
  type ProductSort,
  productsHref,
  sortOptions,
} from "../query";
import type { Product, ProductAvailability, ProductCategoryId } from "../types";
import { ProductGrid } from "./product-grid";

const chipClasses =
  "flex min-h-11 items-center rounded-full border border-input bg-background px-4 text-sm font-extrabold transition-colors hover:border-signal hover:bg-signal-soft aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground";

const emptyQuery: ProductQuery = { q: "", sort: "default" };

/**
 * Instant client-side search/filter/sort over the loaded catalogue.
 * Works identically on the server-rendered app and the static preview:
 * initial state comes from the server-parsed query, then syncs from the URL
 * on mount (static export has no server searchParams) and keeps the URL
 * shareable via history.replaceState without a navigation.
 */
export function ProductExplorer({
  products: allProducts,
  initialQuery,
}: {
  products: readonly Product[];
  initialQuery: ProductQuery;
}) {
  const searchParams = useSearchParams();
  // Static export has no server searchParams, so the URL is the source on
  // first client render; the server-parsed query covers the real app.
  const [query, setQuery] = useState<ProductQuery>(() =>
    searchParams.toString()
      ? parseProductQuery(Object.fromEntries(searchParams))
      : initialQuery,
  );
  const firstSync = useRef(true);

  useEffect(() => {
    if (firstSync.current) {
      firstSync.current = false;
      return;
    }
    const href = productsHref(query);
    // Keep the real pathname incl. base path (usePathname strips it).
    const target = href.replace(/^\/products/, window.location.pathname.replace(/\/$/, ""));
    const current = `${window.location.pathname}${window.location.search}`.replace(/\/$/, "");
    if (target !== current) {
      window.history.replaceState(null, "", target);
    }
  }, [query]);

  const products = useMemo(() => applyProductQuery(allProducts, query), [allProducts, query]);
  const hasFilters = Boolean(query.q || query.category || query.availability || query.sort !== "default");

  const categories: Array<{ id: ProductCategoryId | undefined; label: string }> = [
    { id: undefined, label: "كل الأقسام" },
    ...productCategories,
  ];

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-5 rounded-3xl border bg-card p-5 shadow-card sm:p-6">
        <div className="grid items-end gap-3 sm:grid-cols-[1fr_14rem_14rem]">
          <div className="flex flex-col gap-1">
            <Label htmlFor="product-search">دوّر باسم المنتج</Label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 start-3 my-auto size-5 text-muted-foreground"
              />
              <Input
                id="product-search"
                name="q"
                type="search"
                maxLength={80}
                value={query.q}
                onChange={(event) => setQuery((prev) => ({ ...prev, q: event.target.value }))}
                placeholder="مثال: رسيفر 4K، طبق 85، ريموت…"
                className="min-h-11 scroll-mt-28 ps-10"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="product-availability">حالة التوفر</Label>
            <Select
              id="product-availability"
              value={query.availability ?? "all"}
              onChange={(event) =>
                setQuery((prev) => ({
                  ...prev,
                  availability:
                    event.target.value === "all"
                      ? undefined
                      : (event.target.value as ProductAvailability),
                }))
              }
              className="min-h-11"
            >
              {availabilityOptions.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="product-sort">رتّب حسب</Label>
            <Select
              id="product-sort"
              value={query.sort}
              onChange={(event) =>
                setQuery((prev) => ({ ...prev, sort: event.target.value as ProductSort }))
              }
              className="min-h-11"
            >
              {sortOptions.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <nav aria-label="صفّي حسب القسم">
            <ul className="flex flex-wrap gap-2">
              {categories.map(({ id, label }) => (
                <li key={label}>
                  <button
                    type="button"
                    aria-pressed={query.category === id}
                    onClick={() => setQuery((prev) => ({ ...prev, category: id }))}
                    className={chipClasses}
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          {hasFilters && (
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              onClick={() => setQuery(emptyQuery)}
            >
              <X aria-hidden="true" />
              امسح كل الفلاتر
            </Button>
          )}
        </div>
      </div>

      <section aria-labelledby="results-title">
        <h2 id="results-title" className="sr-only">
          النتائج
        </h2>
        <p role="status" className="mb-4 text-sm text-muted-foreground">
          اللي ظاهر دلوقتي: {formatNumber(products.length)}
          {hasFilters && ` من ${formatNumber(allProducts.length)}`}
        </p>
        {products.length > 0 ? (
          <ProductGrid products={products} />
        ) : allProducts.length === 0 ? (
          <EmptyState
            icon={PackageSearch}
            title="لسه مفيش منتجات ظاهرة"
            description="كلمنا واتساب وقولنا محتاج إيه، وهنقولك المتاح وسعره."
          >
            <Button asChild variant="outline">
              <Link href="/contact">كلمنا من هنا</Link>
            </Button>
          </EmptyState>
        ) : (
          <EmptyState
            icon={PackageSearch}
            title="مفيش حاجة مطابقة لبحثك"
            description="جرّب كلمة تانية، أو امسح الفلاتر وشوف كل المنتجات."
          >
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setQuery(emptyQuery)}>
              امسح البحث والفلاتر
            </Button>
          </EmptyState>
        )}
      </section>
    </div>
  );
}
