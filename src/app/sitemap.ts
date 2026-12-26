import type { MetadataRoute } from "next";

import { getProducts } from "@/features/products/data";
import { getTechnicians } from "@/features/technicians/data";
import { buildSitemap } from "@/lib/seo";

// Regenerate hourly so new products and technicians appear without a redeploy.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // The catalog is optional here: if Supabase is unreachable the static
  // pages still ship instead of failing the whole sitemap.
  const [products, technicians] = await Promise.all([
    getProducts().catch((error) => {
      console.error("[sitemap] products", error);
      return [];
    }),
    getTechnicians().catch((error) => {
      console.error("[sitemap] technicians", error);
      return [];
    }),
  ]);
  return buildSitemap(
    products.map((product) => product.slug),
    technicians.map((technician) => technician.slug),
  );
}
