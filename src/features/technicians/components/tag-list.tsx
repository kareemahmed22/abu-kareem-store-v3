import { Badge } from "@/components/ui/badge";

/** A labelled list of short tags (specialties, service areas). */
export function TagList({ label, items }: { label: string; items: readonly string[] }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm font-bold text-muted-foreground">{label}</p>
      <ul className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <li key={item}>
            <Badge variant="outline">{item}</Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}
