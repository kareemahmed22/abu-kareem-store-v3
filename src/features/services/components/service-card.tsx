import type { CSSProperties } from "react";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

import { type Service, serviceRequestHref, services } from "../services";

export function ServiceCard({
  service,
  headingLevel: Heading = "h3",
}: {
  service: Service;
  headingLevel?: "h2" | "h3";
}) {
  const { id, title, description, icon: Icon } = service;

  return (
    <article
      id={id}
      className="card-glass card-lift group flex h-full scroll-mt-28 flex-col gap-3 rounded-3xl border bg-card p-5 shadow-card sm:gap-4 sm:p-6"
    >
      <span className="flex size-12 items-center justify-center rounded-2xl sm:size-14 bg-gradient-to-br from-[#0b2a4a] to-[#04162e] border border-signal/40 text-signal shadow-card">
        <Icon aria-hidden="true" className="size-7" />
      </span>
      <div>
        <Heading className="text-lg font-black">{title}</Heading>
        <p className="mt-1 text-muted-foreground">{description}</p>
      </div>
      <Button asChild variant="secondary" className="mt-auto w-fit">
        <Link href={serviceRequestHref(id)}>
          اطلب الخدمة
          <ArrowLeft aria-hidden="true" className="transition-transform group-hover:-translate-x-1" />
          <span className="sr-only">: {title}</span>
        </Link>
      </Button>
    </article>
  );
}

export function ServiceList({ headingLevel }: { headingLevel?: "h2" | "h3" }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
      {services.map((service, index) => (
        <li key={service.id} data-reveal style={{ "--reveal-delay": `${(index % 3) * 90}ms` } as CSSProperties}>
          <ServiceCard service={service} headingLevel={headingLevel} />
        </li>
      ))}
    </ul>
  );
}
