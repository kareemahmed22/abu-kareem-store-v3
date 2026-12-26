import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/** The page's single `main` landmark and the skip-link target. */
export function PageMain({ className, ...props }: ComponentProps<"main">) {
  return <main id="main-content" tabIndex={-1} className={cn("flex-1", className)} {...props} />;
}
