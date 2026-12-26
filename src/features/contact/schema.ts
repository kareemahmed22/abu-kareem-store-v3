import { z } from "zod";

import { services } from "@/features/services/services";

export const contactTopics = [
  { value: "service", label: "طلب خدمة" },
  { value: "product", label: "سؤال عن منتج" },
  { value: "other", label: "حاجة تانية" },
] as const;

/** Accepts Arabic-Indic digits, spaces, dashes and the +20 country code. */
export function normalizePhone(value: string) {
  return value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\s-]/g, "")
    .replace(/^(\+|00)20/, "0");
}

export const contactSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "اكتب اسمك (حرفين على الأقل).")
      .max(60, "الاسم طويل أوي، آخره ٦٠ حرف."),
    phone: z
      .string()
      .transform(normalizePhone)
      .pipe(z.string().regex(/^01[0125]\d{8}$/, "اكتب رقم موبايل مصري صح من ١١ رقم.")),
    topic: z.enum(["service", "product", "other"], { error: "اختار نوع الطلب." }),
    service: z.string(),
    message: z
      .string()
      .trim()
      .min(10, "اكتب تفاصيل طلبك (١٠ حروف على الأقل).")
      .max(1000, "الرسالة طويلة أوي، آخرها ١٠٠٠ حرف."),
  })
  .refine(
    (data) => data.topic !== "service" || services.some((service) => service.id === data.service),
    { path: ["service"], message: "اختار الخدمة اللي محتاجها.", when: () => true },
  );

export type ContactField = "name" | "phone" | "topic" | "service" | "message";
export type ContactValues = Record<ContactField, string>;
export type ContactErrors = Partial<Record<ContactField, string>>;

/** First error message per field. */
export function validateContact(values: ContactValues): ContactErrors {
  const result = contactSchema.safeParse(values);
  const errors: ContactErrors = {};

  for (const issue of result.error?.issues ?? []) {
    errors[issue.path[0] as ContactField] ??= issue.message;
  }
  return errors;
}

/** Pre-selects form fields from links such as `/contact?service=receiver-update`. */
export function contactDefaults(params: Record<string, string | string[] | undefined>) {
  const service = services.find(({ id }) => id === params.service)?.id ?? "";
  const topic = contactTopics.find(({ value }) => value === params.topic)?.value;

  return { service, topic: service ? "service" : (topic ?? "") };
}
