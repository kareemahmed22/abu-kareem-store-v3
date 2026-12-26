import type { Metadata } from "next";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "سياسة الخصوصية",
  description: "إزاي محل أبو كريم بيستخدم بياناتك لما تسجل أو تتصفح الموقع.",
  alternates: { canonical: "/privacy" },
};

const sections = [
  {
    title: "إيه البيانات اللي بنجمعها؟",
    body: "لما تسجل دخولك بجوجل أو بالإيميل، بنحفظ اسمك وبريدك الإلكتروني عشان نعرف حسابك ونقدر نتواصل معاك بخصوص طلبك. ولما تتصفح الموقع، بنسجل زيارة الصفحة برقم عشوائي محفوظ في متصفحك، من غير عنوان IP ولا بصمة جهاز، عشان نعرف عدد زوار الموقع بس.",
  },
  {
    title: "بنستخدمها في إيه؟",
    body: "بيانات حسابك بتتستخدم لإدارة حسابك وطلباتك والتواصل معاك عن منتجات وخدمات المحل. أرقام الزيارات بتتستخدم في صورة إحصائيات عامة لتحسين الموقع. ما بنبيعش بياناتك ولا بنشاركها مع أي طرف تالت لأغراض تسويقية.",
  },
  {
    title: "الدخول بجوجل",
    body: "الدخول بجوجل بيتم عن طريق خدمة Supabase للمصادقة. إحنا بنستلم من جوجل اسمك وبريدك الإلكتروني بس، وما بنشوفش كلمة مرور حساب جوجل بتاعك ولا بنقدر نوصل لأي حاجة تانية في حسابك.",
  },
  {
    title: "حقوقك",
    body: "تقدر تطلب حذف حسابك وبياناتك في أي وقت بمراسلتنا على واتساب المحل 01148054555، وهنحذفها من قاعدة بياناتنا. وتقدر تمسح بيانات التصفح من متصفحك في أي وقت فيتوقف عدّ زياراتك برقمك الحالي.",
  },
  {
    title: "تواصل معانا",
    body: "محل أبو كريم، قهبونة، مركز الحسينية، محافظة الشرقية. تليفون وواتساب: 01148054555.",
  },
];

export default function PrivacyPage() {
  return (
    <PageMain>
      <PageHeader
        eyebrow="بياناتك في أمان"
        title="سياسة الخصوصية"
        description="صفحة بسيطة بتشرح إيه اللي بنجمعه وليه، من غير كلام معقد."
      />
      <Container className="py-8 sm:py-12">
        <Card className="mx-auto flex max-w-3xl flex-col gap-6 p-5 sm:p-10">
          {sections.map(({ title, body }) => (
            <section key={title}>
              <h2 className="mb-2 text-xl font-black">{title}</h2>
              <p className="leading-8 text-muted-foreground">{body}</p>
            </section>
          ))}
        </Card>
      </Container>
    </PageMain>
  );
}
