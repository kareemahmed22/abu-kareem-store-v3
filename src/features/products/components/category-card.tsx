import type { CSSProperties } from "react";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { categoryHref, productCategories } from "../categories";
import { CategoryIcon } from "./category-icon";

export function CategoryCard({ category }: { category: (typeof productCategories)[number] }) {
  return (
    <Link
      href={categoryHref(category.id)}
      className="card-glass card-lift group flex h-full flex-col gap-3 rounded-3xl border bg-card p-4 shadow-card sm:gap-4 sm:p-5"
    >
      <span className="flex size-11 items-center justify-center rounded-2xl sm:size-14 bg-gradient-to-br from-[#0b2a4a] to-[#04162e] border border-signal/40 text-signal shadow-card">
        <CategoryIcon id={category.id} className="size-6 sm:size-8" />
      </span>
      <span>
        <span className="block text-base font-black sm:text-lg">{category.label}</span>
        <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground sm:text-sm">{category.description}</span>
      </span>
      <span className="mt-1 inline-flex items-center gap-1 text-sm font-extrabold text-primary sm:mt-auto">
        شوف منتجات القسم
        <ArrowLeft aria-hidden="true" className="size-4 transition-transform group-hover:-translate-x-1" />
      </span>
    </Link>
  );
}

export function CategoryGrid() {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-5 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1">
      {productCategories.map((category, index) => (
        <li key={category.id} data-reveal style={{ "--reveal-delay": `${index * 70}ms` } as CSSProperties}>
          <CategoryCard category={category} />
        </li>
      ))}
    </ul>
  );
}
