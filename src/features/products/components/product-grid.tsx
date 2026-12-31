import type { CSSProperties } from "react";

import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

import type { Product } from "../types";
import { ProductCard, type ProductCardProps } from "./product-card";

const gridClasses = "grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4";

type ProductGridProps = {
  products: readonly Product[];
  headingLevel?: ProductCardProps["headingLevel"];
};

export function ProductGrid({ products, headingLevel }: ProductGridProps) {
  return (
    <ul className={gridClasses}>
      {products.map((product, index) => (
        <li key={product.slug} data-reveal style={{ "--reveal-delay": `${(index % 4) * 70}ms` } as CSSProperties}>
          <ProductCard product={product} headingLevel={headingLevel} />
        </li>
      ))}
    </ul>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className={gridClasses} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <Card key={index} className="overflow-hidden">
          <Skeleton className="aspect-16/10 rounded-none sm:aspect-4/3" />
          <div className="flex flex-col gap-2 p-3 sm:gap-3 sm:p-4">
            <Skeleton className="h-3.5 w-1/3 sm:h-4" />
            <Skeleton className="h-4.5 w-3/4 sm:h-5" />
            <Skeleton className="h-10 sm:h-11" />
          </div>
        </Card>
      ))}
    </div>
  );
}
