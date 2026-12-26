import { Clock, MapPin, MessageCircle, Phone } from "lucide-react";
import type { Metadata } from "next";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { businessDetails } from "@/config/business";
import { ContactForm } from "@/features/contact/contact-form";
import { contactDefaults } from "@/features/contact/schema";
import { formatShopPhone, shopPhoneHref, shopWhatsappHref } from "@/lib/whatsapp";

export const metadata: Metadata = {
  title: "كلمنا — العنوان والتليفون",
  description:
    "محل أبو كريم للدش والرسيفرات: قهبونة، مركز الحسينية، محافظة الشرقية. كلمنا واتساب أو تليفون على 01148054555 أو ابعت طلب خدمة.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage({ searchParams }: PageProps<"/contact">) {
  const defaults = contactDefaults(await searchParams);
  const { address, mapUrl, workingHours } = businessDetails;
  const call = shopPhoneHref();
  const chat = shopWhatsappHref("أهلًا محل أبو كريم، عندي سؤال.");
  const displayPhone = formatShopPhone();

  return (
    <PageMain>
      <PageHeader
        eyebrow="إحنا قريبين منك"
        title="كلمنا وهنرد عليك"
        description="اسأل عن منتج أو اطلب خدمة على واتساب، أو املا النموذج وهيوصلك رسالة جاهزة تبعتها للمحل."
      />
      <Container className="grid items-start gap-6 py-8 sm:py-12 lg:grid-cols-[1fr_1.4fr]">
        <section aria-labelledby="details-title" className="flex flex-col gap-4">
          <h2 id="details-title" className="text-section">
            بياناتنا
          </h2>
          {chat && displayPhone && (
            <a
              href={chat}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-4 rounded-3xl bg-whatsapp p-5 font-black text-whatsapp-foreground shadow-card transition-all hover:-translate-y-0.5 hover:shadow-raised"
            >
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/20">
                <MessageCircle aria-hidden="true" className="size-6" />
              </span>
              <span>
                <span className="block text-lg">كلمنا واتساب</span>
                <bdi dir="ltr" className="block text-base font-bold opacity-90">
                  {displayPhone}
                </bdi>
              </span>
            </a>
          )}
          {call && displayPhone && (
            <a
              href={call}
              className="theme-dark flex items-center gap-4 rounded-3xl bg-signal-arcs p-5 font-black text-foreground shadow-card transition-all hover:-translate-y-0.5 hover:shadow-raised"
            >
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-signal text-primary-foreground">
                <Phone aria-hidden="true" className="size-6" />
              </span>
              <span>
                <span className="block text-lg">اتصل بينا</span>
                <bdi dir="ltr" className="block text-base font-bold text-muted-foreground">
                  {displayPhone}
                </bdi>
              </span>
            </a>
          )}
          {(address || workingHours || mapUrl) && (
            <Card className="p-5">
              <dl className="flex flex-col gap-4">
                {address && (
                  <div className="flex gap-3">
                    <MapPin aria-hidden="true" className="size-5 shrink-0 text-primary" />
                    <div>
                      <dt className="font-black">العنوان</dt>
                      <dd className="text-muted-foreground">{address}</dd>
                    </div>
                  </div>
                )}
                {workingHours && (
                  <div className="flex gap-3">
                    <Clock aria-hidden="true" className="size-5 shrink-0 text-primary" />
                    <div>
                      <dt className="font-black">مواعيد الشغل</dt>
                      <dd className="text-muted-foreground">{workingHours}</dd>
                    </div>
                  </div>
                )}
                {mapUrl && (
                  <dd>
                    <a
                      href={mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center font-extrabold text-primary underline"
                    >
                      افتح في خرائط جوجل
                    </a>
                  </dd>
                )}
              </dl>
            </Card>
          )}
        </section>
        <section aria-labelledby="form-title" id="contact-form" className="scroll-mt-28">
          <h2 id="form-title" className="text-section mb-4">
            ابعت طلبك
          </h2>
          <Card className="p-5 sm:p-7">
            <ContactForm key={`${defaults.topic}|${defaults.service}`} defaults={defaults} />
          </Card>
        </section>
      </Container>
    </PageMain>
  );
}
