import { Pencil } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

import type { TechnicianFormState } from "../types";
import { DeleteTechnicianButton, TechnicianVisibilityButton } from "./technician-row-actions";

type Action = (previous: TechnicianFormState, formData: FormData) => Promise<TechnicianFormState>;

/**
 * The manager's small admin bar on a public directory card: edit (straight
 * to the same technician form in the admin, marked so its back link returns
 * here), hide/show and delete with the usual confirmations. Rendered only
 * for a `technicians:manage` session; the actions themselves re-check that
 * permission on the server and land back on `/technicians`.
 */
export function TechnicianCardAdminActions({
  technicianId,
  technicianName,
  isPublished,
  isActive,
  visibilityAction,
  deleteAction,
}: {
  technicianId: string;
  technicianName: string;
  isPublished: boolean;
  isActive: boolean;
  visibilityAction: Action;
  deleteAction: Action;
}) {
  const triggerClassName = "flex-1 px-2 text-[13px]";
  return (
    <div
      aria-label={`إدارة فني «${technicianName}»`}
      className="mt-1 flex flex-wrap gap-2 border-t border-dashed pt-3"
    >
      <Button asChild variant="secondary" size="sm" className={triggerClassName}>
        <Link
          href={`/admin/technicians/${technicianId}?from=technicians`}
          aria-label={`تعديل فني «${technicianName}»`}
        >
          <Pencil aria-hidden="true" />
          تعديل
        </Link>
      </Button>
      <TechnicianVisibilityButton
        action={visibilityAction}
        technicianName={technicianName}
        isPublished={isPublished}
        isActive={isActive}
        compact
        returnTo="/technicians"
        triggerClassName={triggerClassName}
      />
      <DeleteTechnicianButton
        action={deleteAction}
        technicianName={technicianName}
        isPublished={isPublished}
        returnTo="/technicians"
        triggerClassName={triggerClassName}
      />
    </div>
  );
}
