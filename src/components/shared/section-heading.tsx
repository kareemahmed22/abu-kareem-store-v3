import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type SectionHeadingProps = {
  id: string;
  title: string;
  description?: string;
  eyebrow?: string;
  action?: ReactNode;
  className?: string;
};

export function SectionHeading({ id, title, description, eyebrow, action, className }: SectionHeadingProps) {
  return (
    <div data-reveal className={cn("mb-6 flex flex-wrap items-end justify-between gap-3 sm:mb-8 sm:gap-4", className)}>
      <div className="max-w-2xl">
        {eyebrow && (
          <p className="mb-2.5 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-[13px] font-black text-primary">
            <span aria-hidden="true" className="animate-glow-dot size-1.5 rounded-full bg-gradient-to-l from-amber-400 to-cyan-400" />
            {eyebrow}
          </p>
        )}
        <h2 id={id} className="text-section">
          {title}
        </h2>
        {description && <p className="mt-1 text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}
