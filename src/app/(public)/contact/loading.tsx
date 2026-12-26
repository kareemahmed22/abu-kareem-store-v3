import { Container } from "@/components/layout/container";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  // Not a `main`: while streaming, this and the page are both in the HTML.
  return (
    <div aria-busy="true" className="flex-1 py-16">
      <Container className="flex flex-col gap-4">
        <span role="status" className="sr-only">
          بنحمّل الصفحة…
        </span>
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-2/3" />
      </Container>
    </div>
  );
}
