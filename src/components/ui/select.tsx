import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

import { fieldClasses } from "./input";

/** Native select: accessible and familiar on mobile without extra JavaScript. */
function Select({ className, ...props }: ComponentProps<"select">) {
  return <select data-slot="select" className={cn(fieldClasses, "h-11", className)} {...props} />;
}

export { Select };
