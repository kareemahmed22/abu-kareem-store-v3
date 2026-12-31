import { MapPin, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";

import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { businessDetails } from "@/config/business";
import { shopPhoneHref, shopWhatsappHref } from "@/lib/whatsapp";

export function ContactCta() {
  const chat = shopWhatsappHref("أهلًا محل أبو كريم، محتاج جهاز أو فني.");
  const call = shopPhoneHref();
  const { address, mapUrl } = businessDetails;

  return (
    <section aria-labelledby="contact-cta-title" className="py-11 sm:py-20">
      <Container>
        <div data-reveal className="theme-dark bg-signal-arcs relative flex flex-col items-start justify-between gap-5 overflow-hidden rounded-[1.75rem] border border-amber-300/25 p-6 text-foreground shadow-raised sm:gap-6 sm:rounded-[2rem] sm:p-12 md:flex-row md:items-center">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 end-0 size-64 rounded-full bg-[radial-gradient(closest-side,rgb(251_191_36/0.18),transparent)]"
          />
          <div className="relative">
            <h2 id="contact-cta-title" className="text-section">
              محتاج جهاز <span className="text-gold-gradient">أو فني؟</span>
            </h2>
            <p className="mt-2 max-w-xl text-muted-foreground">
              كلمنا واتساب أو اتصل بينا، أو عدّي علينا في المحل في قهبونة.
            </p>
            {businessDetails.phone && (
              <p dir="ltr" className="mt-3 text-start text-xl font-black tracking-wide text-signal sm:text-2xl">
                {businessDetails.phone.replace("+20", "0")}
              </p>
            )}
            {address && (
              <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-signal/40 bg-signal/10 px-4 py-2 text-sm font-extrabold text-signal">
                <MapPin aria-hidden="true" className="size-4" />
                {address}
              </p>
            )}
          </div>
          <div className="relative grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:flex-wrap sm:gap-3">
            {chat && (
              <Button asChild size="lg" variant="whatsapp" className="max-sm:h-12 max-sm:px-2 max-sm:text-sm">
                <a href={chat} target="_blank" rel="noreferrer">
                  <MessageCircle aria-hidden="true" />
                  كلمنا واتساب
                </a>
              </Button>
            )}
            {mapUrl && (
              <Button asChild size="lg" variant="signal" className="max-sm:h-12 max-sm:px-2 max-sm:text-sm">
                <a href={mapUrl} target="_blank" rel="noreferrer">
                  <MapPin aria-hidden="true" />
                  افتح في خرائط جوجل
                </a>
              </Button>
            )}
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-white/30 bg-transparent text-foreground hover:bg-accent hover:text-foreground max-sm:h-12 max-sm:px-2 max-sm:text-sm"
            >
              <Link href="/services">شوف الخدمات</Link>
            </Button>
            {call && (
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-white/30 bg-transparent text-foreground hover:bg-accent hover:text-foreground max-sm:h-12 max-sm:px-2 max-sm:text-sm"
              >
                <a href={call}>
                  <Phone aria-hidden="true" />
                  اتصل بينا
                </a>
              </Button>
            )}
          </div>
        </div>
      </Container>
    </section>
  );
}
