import type { ProductCategoryId } from "./types";

export const productCategories: ReadonlyArray<{
  id: ProductCategoryId;
  label: string;
  description: string;
}> = [
  { id: "receivers", label: "الرسيفرات", description: "رسيفرات HD و4K لكل الشاشات" },
  { id: "remotes", label: "الريموتات", description: "ريموتات للرسيفر والشاشة وريموت متعدد" },
  { id: "screens", label: "الشاشات", description: "شاشات وحوامل تثبيت" },
  { id: "dishes", label: "الأطباق والعدسات", description: "أطباق وعدسات لإشارة أقوى" },
  { id: "accessories", label: "الإكسسوارات", description: "سلك ووصلات ومستلزمات تركيب" },
];

export const getCategoryLabel = (id: ProductCategoryId) =>
  productCategories.find((category) => category.id === id)?.label ?? "";

export const categoryHref = (id: ProductCategoryId) => `/products?category=${id}`;
