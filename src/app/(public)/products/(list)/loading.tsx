import { Container } from "@/components/layout/container";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductGridSkeleton } from "@/features/products/components/product-grid";

export default function ProductsLoading() {
  // Not a `main`: while streaming, this and the page are both in the HTML.
  return (
    <div aria-busy="true" className="flex-1">
      <Container className="flex flex-col gap-8 py-10">
        <span role="status" className="sr-only">
          بنحمّل المنتجات…
        </span>
        <Skeleton className="h-11" />
        <ProductGridSkeleton />
      </Container>
    </div>
  );
}
