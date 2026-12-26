import type { CSSProperties } from "react";

import { Container } from "@/components/layout/container";
import { SectionHeading } from "@/components/shared/section-heading";
import { formatNumber } from "@/lib/utils/format";

// A customer's path through the shop, in order, so the numbering carries meaning.
const steps = [
  { title: "اختار اللي محتاجه", description: "شوف الرسيفرات والأطباق والشاشات والخدمات." },
  { title: "كلمنا واتساب", description: "اسأل عن السعر والمتاح وأي تفاصيل تهمك." },
  { title: "نتفق على كل حاجة", description: "نحدد معاك المطلوب والتكلفة والمعاد المناسب." },
  { title: "استلم وارتاح", description: "تستلم جهازك أو تخلص خدمة التركيب والصيانة." },
];

export function ProcessSection() {
  return (
    <section aria-labelledby="why-title" className="bg-stars border-y bg-card py-11 sm:py-20">
      <Container>
        <SectionHeading
          id="why-title"
          eyebrow="أربع خطوات"
          title="ليه أبو كريم؟"
          description="من اختيار الجهاز لحد التركيب والصيانة، كل حاجة من مكان واحد."
        />
        <ol className="relative grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <span
            aria-hidden="true"
            className="bg-signal-gold-line absolute inset-x-8 top-9 hidden h-px opacity-60 lg:block"
          />
          {steps.map((step, index) => (
            <li
              key={step.title}
              data-reveal
              style={{ "--reveal-delay": `${index * 90}ms` } as CSSProperties}
              className="card-lift relative overflow-hidden rounded-3xl border bg-background p-4 shadow-card sm:p-6"
            >
              <span
                aria-hidden="true"
                className="absolute -top-2 end-2 text-5xl font-black text-primary/10 sm:-top-3 sm:end-3 sm:text-7xl"
              >
                {formatNumber(index + 1)}
              </span>
              <span className="relative flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-amber-500 text-sm font-black text-amber-950 shadow-card sm:size-11 sm:text-base">
                {formatNumber(index + 1)}
              </span>
              <h3 className="relative mt-3 text-base font-black sm:mt-4 sm:text-lg">{step.title}</h3>
              <p className="relative mt-1 text-sm text-muted-foreground">{step.description}</p>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
