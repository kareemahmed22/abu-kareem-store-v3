import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  headingLevel?: "h2" | "h3";
  children?: ReactNode;
};

export function EmptyState({
  icon: Icon,
  title,
  description,
  headingLevel: Heading = "h3",
  children,
}: EmptyStateProps) {
  return (
    <div className="bg-stars flex flex-col items-center gap-3 rounded-3xl border border-dashed border-input bg-card px-5 py-10 sm:py-14 text-center shadow-card">
      <span className="flex size-16 items-center justify-center rounded-full bg-signal-soft text-primary">
        <Icon aria-hidden="true" className="size-8" />
      </span>
      <Heading className="text-xl font-black">{title}</Heading>
      <p className="max-w-md text-muted-foreground">{description}</p>
      {children}
    </div>
  );
}
