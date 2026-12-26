"use client";

import { TriangleAlert } from "lucide-react";
import { useEffect } from "react";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { Button } from "@/components/ui/button";

import { EmptyState } from "./empty-state";

export type ErrorBoundaryProps = { error: unknown; retry: () => void };

export function ErrorState({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <PageMain className="py-16">
      <Container>
        <EmptyState
          icon={TriangleAlert}
          headingLevel="h2"
          title="حصلت مشكلة"
          description="جرّب تاني بعد شوية، ولو فضلت كده كلمنا واتساب."
        >
          <Button onClick={() => retry()}>جرّب تاني</Button>
        </EmptyState>
      </Container>
    </PageMain>
  );
}
