import type { ReactNode } from "react";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";

type StatusScreenProps = {
  title: string;
  description: string;
  eyebrow?: string;
  children?: ReactNode;
};

/** Centered page-level message, used by not-found screens. */
export function StatusScreen({ title, description, eyebrow, children }: StatusScreenProps) {
  return (
    <PageMain className="flex min-h-[60vh] items-center py-16">
      <Container className="flex flex-col items-center gap-4 text-center">
        {eyebrow && <p className="text-lg font-bold text-primary">{eyebrow}</p>}
        <h1 className="text-title">{title}</h1>
        <p className="max-w-prose text-muted-foreground">{description}</p>
        {children}
      </Container>
    </PageMain>
  );
}
