import { Container } from "@/components/layout/container";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminProductsLoading() {
  // Not a `main`: while streaming, this and the page are both in the HTML.
  return (
    <div aria-busy="true" className="flex-1">
      <Container className="flex flex-col gap-4 py-10">
        <span role="status" className="sr-only">
          جارٍ تحميل المنتجات…
        </span>
        <Skeleton className="h-14" />
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-28" />
        ))}
      </Container>
    </div>
  );
}
