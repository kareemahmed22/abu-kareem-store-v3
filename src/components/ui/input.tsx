import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/** Shared look for text inputs, textareas and selects. 16px text avoids iOS zoom. */
export const fieldClasses =
  "w-full rounded-xl border border-input bg-card px-3.5 text-base text-card-foreground placeholder:text-muted-foreground disabled:opacity-50 aria-invalid:border-destructive";

function Input({ className, type = "text", ...props }: ComponentProps<"input">) {
  return (
    <input data-slot="input" type={type} className={cn(fieldClasses, "h-11", className)} {...props} />
  );
}

export { Input };
