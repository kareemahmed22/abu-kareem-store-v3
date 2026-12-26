import "server-only";

import { signImagePaths } from "@/features/products/image-urls";
import type { ProductAvailability } from "@/features/products/types";
import type { createClient } from "@/lib/supabase/server";

import { ADMIN_PAGE_SIZE, type AdminFilters, escapeLike } from "./filters";
import type { AdminImage } from "./types";

type Db = Awaited<ReturnType<typeof createClient>>;

export type AdminCategory = { id: string; name: string; slug: string; isActive: boolean };

export type AdminProductRow = {
  id: string;
  slug: string;
  name: string;
  categoryName: string;
  pricePiasters: number | null;
  availability: ProductAvailability;
  isPublished: boolean;
  updatedAt: string;
  thumbnail: string | null;
};

export type AdminProductDetails = {
  id: string;
  slug: string;
  name: string;
  categoryId: string;
  description: string | null;
  pricePiasters: number | null;
  availability: ProductAvailability;
  isPublished: boolean;
  images: AdminImage[];
};

/** The caller is an admin (checked by the page), and RLS checks it again in the database. */
export async function listCategories(db: Db): Promise<AdminCategory[]> {
  const { data, error } = await db
    .from("categories")
    .select("id, name, slug, is_active")
    .order("display_order");
  if (error) throw new Error("تعذر تحميل الأقسام.");
  return data.map((row) => ({ id: row.id, name: row.name, slug: row.slug, isActive: row.is_active }));
}

export async function listAdminProducts(
  db: Db,
  filters: AdminFilters,
  categories: readonly AdminCategory[],
): Promise<{ rows: AdminProductRow[]; total: number }> {
  let query = db
    .from("products")
    .select("id, slug, name, category_id, price, availability_status, is_published, updated_at", {
      count: "exact",
    })
    .order("updated_at", { ascending: false })
    .order("id");
  if (filters.q) query = query.ilike("name", `%${escapeLike(filters.q)}%`);
  if (filters.category) query = query.eq("category_id", filters.category);
  if (filters.status !== "all") query = query.eq("is_published", filters.status === "published");
  if (filters.availability !== "all") query = query.eq("availability_status", filters.availability);

  const from = (filters.page - 1) * ADMIN_PAGE_SIZE;
  const { data, error, count } = await query.range(from, from + ADMIN_PAGE_SIZE - 1);
  if (error) throw new Error("تعذر تحميل المنتجات.");

  // One picture per row: the first by display order.
  const ids = data.map((row) => row.id);
  const thumbnails = new Map<string, string>();
  if (ids.length > 0) {
    const { data: images } = await db
      .from("product_images")
      .select("product_id, storage_path, display_order")
      .in("product_id", ids)
      .order("display_order");
    const first = new Map<string, string>();
    for (const image of images ?? []) {
      if (!first.has(image.product_id)) first.set(image.product_id, image.storage_path);
    }
    const urls = await signImagePaths(db, [...first.values()]);
    for (const [productId, path] of first) {
      const url = urls.get(path);
      if (url) thumbnails.set(productId, url);
    }
  }

  const categoryName = new Map(categories.map((category) => [category.id, category.name]));
  return {
    total: count ?? data.length,
    rows: data.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      categoryName: categoryName.get(row.category_id) ?? "—",
      pricePiasters: row.price,
      availability: row.availability_status,
      isPublished: row.is_published,
      updatedAt: row.updated_at,
      thumbnail: thumbnails.get(row.id) ?? null,
    })),
  };
}

export async function getAdminProduct(db: Db, id: string): Promise<AdminProductDetails | null> {
  const { data: product, error } = await db
    .from("products")
    .select("id, slug, name, category_id, description, price, availability_status, is_published")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("تعذر تحميل المنتج.");
  if (!product) return null;

  const { data: images, error: imagesError } = await db
    .from("product_images")
    .select("id, storage_path, alt_text, display_order")
    .eq("product_id", id)
    .order("display_order")
    .order("created_at");
  if (imagesError) throw new Error("تعذر تحميل صور المنتج.");

  const urls = await signImagePaths(db, images.map((image) => image.storage_path));
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    categoryId: product.category_id,
    description: product.description,
    pricePiasters: product.price,
    availability: product.availability_status,
    isPublished: product.is_published,
    images: images.map((image) => ({
      id: image.id,
      alt: image.alt_text,
      order: image.display_order,
      url: urls.get(image.storage_path) ?? null,
    })),
  };
}
