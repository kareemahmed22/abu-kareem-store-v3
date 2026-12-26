export const COMPARE_STORAGE_KEY = "abu-kareem-compare";
export const COMPARE_EVENT = "abu-kareem-compare-change";
export const MAX_COMPARE = 4;
export const MIN_COMPARE = 2;

export type CompareItem = { slug: string; name: string; image?: string };

export function toggleCompare(
  list: readonly CompareItem[],
  item: CompareItem,
): { list: CompareItem[]; added: boolean; full: boolean } {
  if (list.some((entry) => entry.slug === item.slug)) {
    return { list: list.filter((entry) => entry.slug !== item.slug), added: false, full: false };
  }
  if (list.length >= MAX_COMPARE) return { list: [...list], added: false, full: true };
  return { list: [...list, item], added: true, full: false };
}

export function parseCompare(raw: string | null): CompareItem[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const items: CompareItem[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue;
      const { slug, name, image } = entry as Record<string, unknown>;
      if (typeof slug !== "string" || typeof name !== "string" || seen.has(slug)) continue;
      seen.add(slug);
      items.push({ slug, name, ...(typeof image === "string" ? { image } : {}) });
      if (items.length >= MAX_COMPARE) break;
    }
    return items;
  } catch {
    return [];
  }
}

export function specLabels(products: readonly { specs?: { label: string }[] }[]): string[] {
  const labels: string[] = [];
  for (const product of products)
    for (const spec of product.specs ?? [])
      if (!labels.includes(spec.label)) labels.push(spec.label);
  return labels;
}
