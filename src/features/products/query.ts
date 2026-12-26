import { z } from "zod";

import { getCategoryLabel } from "./categories";
import { type Product, productAvailabilities, productCategoryIds } from "./types";

export const sortOptions = [
  { value: "default", label: "الترتيب المعتاد" },
  { value: "name", label: "الاسم من أ لـ ي" },
  { value: "price-asc", label: "السعر: الأقل الأول" },
  { value: "price-desc", label: "السعر: الأعلى الأول" },
] as const;

export type ProductSort = (typeof sortOptions)[number]["value"];

export const availabilityOptions = [
  { value: "all", label: "الكل، متوفر وغيره" },
  { value: "in_stock", label: "متوفر" },
  { value: "on_request", label: "متوفر عند الطلب" },
  { value: "out_of_stock", label: "غير متوفر" },
] as const;

// `catch` makes hand-edited or repeated URL parameters fall back safely.
const querySchema = z.object({
  q: z.string().trim().max(80).catch(""),
  category: z.enum(productCategoryIds).optional().catch(undefined),
  availability: z.enum(productAvailabilities).optional().catch(undefined),
  sort: z.enum(["default", "name", "price-asc", "price-desc"]).catch("default"),
});

export type ProductQuery = z.infer<typeof querySchema>;

export const parseProductQuery = (params: Record<string, string | string[] | undefined>) =>
  querySchema.parse(params);

export function productsHref({ q, category, availability, sort }: Partial<ProductQuery>) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (category) params.set("category", category);
  if (availability) params.set("availability", availability);
  if (sort && sort !== "default") params.set("sort", sort);
  const search = params.toString();
  return search ? `/products?${search}` : "/products";
}

/**
 * Forgiving Arabic normalization for search: strips diacritics and tatweel,
 * unifies ة/ه, ى/ي, hamza forms and Arabic-Indic digits, lowercases Latin.
 */
export function normalizeSearchText(text: string): string {
  return text
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0))
    .toLocaleLowerCase("ar")
    .replace(/\s+/g, " ")
    .trim();
}

function productSearchText(product: Product): string {
  return normalizeSearchText(
    [product.name, product.description ?? "", getCategoryLabel(product.categoryId)].join(" "),
  );
}

/** Every word in the query must appear somewhere in name/description/category. */
export function matchesSearch(product: Product, rawQuery: string): boolean {
  const needle = normalizeSearchText(rawQuery);
  if (!needle) return true;
  const haystack = productSearchText(product);
  return needle.split(" ").every((word) => haystack.includes(word));
}

/** In-memory filtering, shared by the server page and the client explorer. */
export function applyProductQuery(products: readonly Product[], query: ProductQuery): Product[] {
  const matches = products.filter(
    (product) =>
      (!query.category || product.categoryId === query.category) &&
      (!query.availability || product.availability === query.availability) &&
      matchesSearch(product, query.q),
  );

  if (query.sort === "name") return matches.sort((a, b) => a.name.localeCompare(b.name, "ar"));
  if (query.sort === "default") return matches;

  const direction = query.sort === "price-asc" ? 1 : -1;
  // Unpriced products always go last.
  return matches.sort((a, b) => {
    if (a.pricePiasters === null) return b.pricePiasters === null ? 0 : 1;
    if (b.pricePiasters === null) return -1;
    return (a.pricePiasters - b.pricePiasters) * direction;
  });
}
