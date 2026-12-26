import { z } from "zod";

import { productAvailabilities } from "@/features/products/types";

export const ADMIN_PAGE_SIZE = 20;

// `catch` keeps hand-edited or repeated URL parameters harmless.
const filtersSchema = z.object({
  q: z.string().trim().max(80).catch(""),
  category: z.uuid().optional().catch(undefined),
  status: z.enum(["all", "published", "draft"]).catch("all"),
  availability: z.enum(["all", ...productAvailabilities]).catch("all"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

export type AdminFilters = z.infer<typeof filtersSchema>;

export const parseAdminFilters = (params: Record<string, string | string[] | undefined>) =>
  filtersSchema.parse(params);

export function adminProductsHref(filters: Partial<AdminFilters>) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.category) params.set("category", filters.category);
  if (filters.status && filters.status !== "all") params.set("status", filters.status);
  if (filters.availability && filters.availability !== "all") params.set("availability", filters.availability);
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  const search = params.toString();
  return search ? `/admin/products?${search}` : "/admin/products";
}

/** Escapes the characters that mean something inside an ILIKE pattern. */
export const escapeLike = (value: string) => value.replace(/[\\%_]/g, (match) => `\\${match}`);
