import { ArrowLeft, BadgeCheck, EyeOff } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import type { Technician } from "../types";
import { TagList } from "./tag-list";
import { TechnicianAvatar } from "./technician-avatar";
import { TechnicianContact } from "./technician-contact";

export function TechnicianCard({
  technician,
  headingLevel: Heading = "h2",
  adminStatus,
  adminActions,
}: {
  technician: Technician;
  headingLevel?: "h2" | "h3";
  /**
   * Manager-only state label («مخفي من العرض» / «معطّل») for a technician
   * visitors cannot see; its presence also drops the public details link,
   * which would 404 for a hidden record. Never passed for visitors.
   */
  adminStatus?: string;
  /** Manager-only controls (edit / hide-show / delete); never rendered for visitors. */
  adminActions?: ReactNode;
}) {
  return (
    <Card className="flex h-full flex-col gap-4 overflow-hidden p-6 transition-all hover:-translate-y-1 hover:shadow-raised">
      <div className="flex items-center gap-4">
        <TechnicianAvatar name={technician.name} photoUrl={technician.photoUrl} />
        <div className="min-w-0">
          <Heading className="text-lg font-black break-words">{technician.name}</Heading>
          <p className="flex items-center gap-1 text-sm font-bold text-primary">
            <BadgeCheck aria-hidden="true" className="size-4" />
            فني في محل أبو كريم
          </p>
          {adminStatus && (
            <Badge variant="notice" className="mt-1.5">
              <EyeOff aria-hidden="true" className="size-3.5" />
              {adminStatus}
            </Badge>
          )}
        </div>
      </div>
      {technician.description && (
        <p className="line-clamp-3 text-muted-foreground">{technician.description}</p>
      )}
      <TagList label="بيشتغل في" items={technician.specialties} />
      <TagList label="بيخدم مناطق" items={technician.serviceAreas} />
      <div className="mt-auto flex flex-col gap-2 pt-2">
        <TechnicianContact technician={technician} />
        {!adminStatus && (
          <Button asChild variant="ghost">
            <Link href={`/technicians/${technician.slug}`}>
              شوف التفاصيل
              <ArrowLeft aria-hidden="true" />
              <span className="sr-only">: {technician.name}</span>
            </Link>
          </Button>
        )}
        {adminActions}
      </div>
    </Card>
  );
}
