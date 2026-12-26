import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TagList } from "@/features/technicians/components/tag-list";
import { TechnicianAvatar } from "@/features/technicians/components/technician-avatar";
import { TechnicianContact } from "@/features/technicians/components/technician-contact";
import { getTechnicianBySlug } from "@/features/technicians/data";

export async function generateMetadata({ params }: PageProps<"/technicians/[slug]">): Promise<Metadata> {
  const technician = await getTechnicianBySlug((await params).slug);
  return technician
    ? {
        title: `${technician.name} — فني في محل أبو كريم`,
        description:
          technician.description ??
          `${technician.name}، فني تركيب وصيانة دش في محل أبو كريم بالحسينية، الشرقية.`,
        alternates: { canonical: `/technicians/${technician.slug}` },
      }
    : { title: "الفني ده مش موجود", robots: { index: false, follow: false } };
}

export default async function TechnicianPage({ params }: PageProps<"/technicians/[slug]">) {
  const technician = await getTechnicianBySlug((await params).slug);
  if (!technician) notFound();

  return (
    <PageMain>
      <Container className="flex max-w-3xl flex-col gap-6 py-10">
        <Card className="flex flex-col gap-6 p-5 sm:p-8">
          <div className="flex items-center gap-4">
            <TechnicianAvatar name={technician.name} photoUrl={technician.photoUrl} className="size-20" />
            <h1 className="text-title break-words">{technician.name}</h1>
          </div>
          {technician.description && <p className="whitespace-pre-line">{technician.description}</p>}
          <TagList label="بيشتغل في" items={technician.specialties} />
          <TagList label="بيخدم مناطق" items={technician.serviceAreas} />
          <TechnicianContact technician={technician} size="lg" />
        </Card>
        <Button asChild variant="ghost" className="w-fit">
          <Link href="/technicians">ارجع لقائمة الفنيين</Link>
        </Button>
      </Container>
    </PageMain>
  );
}
