import "server-only";

import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

import { placeholderProducts } from "./placeholders";
import { MAX_IMAGES_PER_PRODUCT } from "./image-rules";
import { signImagePaths } from "./image-urls";
import {
  productCategoryIds,
  type Product,
  type ProductCategoryId,
  type ProductImage,
} from "./types";

/**
 * Stand-ins need an explicit opt-in and are never available in a production
 * build, whatever the flag says. Allow-list, so unknown environments stay empty.
 */
function placeholdersEnabled() {
  const { NODE_ENV, SHOW_PLACEHOLDER_PRODUCTS } = process.env;
  return (NODE_ENV === "development" || NODE_ENV === "test") && SHOW_PLACEHOLDER_PRODUCTS === "true";
}

function isProductCategoryId(value: string): value is ProductCategoryId {
  return (productCategoryIds as readonly string[]).includes(value);
}

type ImageRow = { product_id: string; storage_path: string; alt_text: string; display_order: number };

/**
 * Images are optional decoration: if they cannot be read or signed the products
 * still render, without pictures. Rows are matched to the products already loaded,
 * so an image of anything else is never used (RLS also hides it from visitors).
 */
async function loadImages(
  supabase: Awaited<ReturnType<typeof createClient>>,
  productIds: readonly string[],
  perProduct: number,
  onlyThese: boolean,
): Promise<Map<string, ProductImage[]>> {
  const byProduct = new Map<string, ProductImage[]>();
  if (productIds.length === 0) return byProduct;

  let query = supabase
    .from("product_images")
    .select("product_id, storage_path, alt_text, display_order")
    .order("display_order");
  if (onlyThese) query = query.in("product_id", [...productIds]);
  const result = await query;
  if (!result || result.error || !result.data) {
    console.error("[product-catalog] Failed to load product images", result?.error);
    return byProduct;
  }

  const wanted = new Set(productIds);
  const chosen: ImageRow[] = [];
  const counts = new Map<string, number>();
  for (const row of result.data as ImageRow[]) {
    if (!wanted.has(row.product_id)) continue;
    const count = counts.get(row.product_id) ?? 0;
    if (count >= perProduct) continue;
    counts.set(row.product_id, count + 1);
    chosen.push(row);
  }

  const urls = await signImagePaths(supabase, chosen.map((row) => row.storage_path));
  for (const row of chosen) {
    const src = urls.get(row.storage_path);
    if (!src) continue;
    byProduct.set(row.product_id, [...(byProduct.get(row.product_id) ?? []), { src, alt: row.alt_text }]);
  }
  return byProduct;
}

/**
 * Public catalog reads only. RLS remains the source of truth: visitors can see
 * published products and active categories only, and the explicit filters below
 * keep that true even when an admin is signed in. `imagesPerProduct` is 1 for
 * lists (the primary picture) and larger for a single product.
 */
async function fetchCatalog(options: { slug?: string; imagesPerProduct: number }): Promise<Product[]> {
  const supabase = await createClient();
  let productsQuery = supabase
    .from("products")
    .select("id, slug, name, category_id, description, price, availability_status")
    .eq("is_published", true)
    .order("created_at", { ascending: false });
  if (options.slug !== undefined) productsQuery = productsQuery.eq("slug", options.slug);

  const [categoriesResult, productsResult] = await Promise.all([
    supabase.from("categories").select("id, slug").eq("is_active", true).order("display_order"),
    productsQuery,
  ]);

  if (categoriesResult.error) {
    console.error("[product-catalog] Failed to load active categories", categoriesResult.error);
    throw new Error("تعذر تحميل أقسام المنتجات.");
  }
  if (productsResult.error) {
    console.error("[product-catalog] Failed to load published products", productsResult.error);
    throw new Error("تعذر تحميل المنتجات.");
  }

  const categoryById = new Map(
    categoriesResult.data.map((category) => [category.id, category.slug] as const),
  );
  const rows = productsResult.data.filter((row) => {
    const slug = categoryById.get(row.category_id);
    return slug !== undefined && isProductCategoryId(slug);
  });
  const images = await loadImages(
    supabase,
    rows.map((row) => row.id),
    options.imagesPerProduct,
    options.slug !== undefined,
  );

  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    categoryId: categoryById.get(row.category_id) as ProductCategoryId,
    description: row.description,
    pricePiasters: row.price,
    availability: row.availability_status,
    images: images.get(row.id) ?? [],
  }));
}

export async function getProducts(): Promise<Product[]> {
  if (!isSupabaseConfigured()) {
    return placeholdersEnabled() ? placeholderProducts : [];
  }
  return fetchCatalog({ imagesPerProduct: 1 });
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  if (!isSupabaseConfigured()) {
    return (await getProducts()).find((product) => product.slug === slug) ?? null;
  }
  const [product] = await fetchCatalog({ slug, imagesPerProduct: MAX_IMAGES_PER_PRODUCT });
  return product ?? null;
}

export async function getRelatedProducts(product: Product, limit = 4): Promise<Product[]> {
  return (await getProducts())
    .filter((other) => other.categoryId === product.categoryId && other.slug !== product.slug)
    .slice(0, limit);
}
