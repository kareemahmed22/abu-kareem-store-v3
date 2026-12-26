import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ProcessSection } from "@/features/home/process-section";

const html = renderToStaticMarkup(createElement(ProcessSection));
const textOf = (tag: string) =>
  [...html.matchAll(new RegExp(`<${tag}[^>]*>([^<]*)</${tag}>`, "g"))].map((match) => match[1]);

describe("home page process section", () => {
  it("lists the four customer steps in order", () => {
    expect(textOf("h3")).toEqual([
      "اختار اللي محتاجه",
      "كلمنا واتساب",
      "نتفق على كل حاجة",
      "استلم وارتاح",
    ]);
  });

  it("shows the approved description for each step", () => {
    expect(textOf("p")).toEqual(
      expect.arrayContaining([
        "شوف الرسيفرات والأطباق والشاشات والخدمات.",
        "اسأل عن السعر والمتاح وأي تفاصيل تهمك.",
        "نحدد معاك المطلوب والتكلفة والمعاد المناسب.",
        "تستلم جهازك أو تخلص خدمة التركيب والصيانة.",
      ]),
    );
  });

  it("does not suggest online order management or technician assignment", () => {
    expect(html).not.toMatch(/فني(?!ة)|تكليف|الإدارة|إدارة|متابعة|الطلب|تتبع/);
  });
});
