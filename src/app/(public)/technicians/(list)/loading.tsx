import { Container } from "@/components/layout/container";
import { Skeleton } from "@/components/ui/skeleton";

export default function TechniciansLoading() {
  // Not a `main`: while streaming, this and the page are both in the HTML.
  return (
    <div aria-busy="true" className="flex-1">
      <Container className="flex flex-col gap-6 py-10">
        <span role="status" className="sr-only">
          بنحمّل الفنيين…
        </span>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-72" />
          ))}
        </div>
      </Container>
    </div>
  );
}
