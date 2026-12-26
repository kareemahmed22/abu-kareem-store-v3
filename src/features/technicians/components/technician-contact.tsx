import { MessageCircle, Phone } from "lucide-react";

import { Button } from "@/components/ui/button";

import { formatMobile, phoneHref, whatsappHref } from "../contact";
import type { Technician } from "../types";

/**
 * Call and WhatsApp buttons. A button appears only when its link can be built from a
 * valid stored number, so there is never a dead or malformed link.
 */
export function TechnicianContact({
  technician,
  size = "default",
  className,
}: {
  technician: Pick<Technician, "name" | "phone" | "whatsapp">;
  size?: "default" | "lg";
  className?: string;
}) {
  const call = phoneHref(technician.phone);
  const base = whatsappHref(technician.whatsapp);
  const chat = base ? `${base}?text=${encodeURIComponent(`أهلًا ${technician.name}، محتاج خدمة تركيب/صيانة من محل أبو كريم.`)}` : null;
  if (!call && !chat) return null;

  return (
    <div className={className ?? "flex flex-wrap gap-2 [&>*]:flex-1"}>
      {call && (
        <Button asChild size={size}>
          <a href={call}>
            <Phone aria-hidden="true" />
            اتصال<span className="sr-only"> بالفني {technician.name}: {formatMobile(technician.phone)}</span>
          </a>
        </Button>
      )}
      {chat && (
        <Button asChild size={size} variant="whatsapp">
          {/* Opens WhatsApp in a new tab; `noreferrer` also implies `noopener`. */}
          <a href={chat} target="_blank" rel="noreferrer">
            <MessageCircle aria-hidden="true" />
            واتساب<span className="sr-only"> مع الفني {technician.name} (يفتح في نافذة جديدة)</span>
          </a>
        </Button>
      )}
    </div>
  );
}
