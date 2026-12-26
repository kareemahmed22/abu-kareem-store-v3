import { parseEnv, siteUrlSchema } from "@/lib/validations/env";

export const siteConfig = {
  name: "أبو كريم",
  legalName: "محل أبو كريم",
  nameEn: "Abu Kareem",
  category: "دش ورسيفرات وشاشات",
  categoryEn: "Satellite & Electronics Solutions",
  description: "رسيفرات وشاشات وأطباق وريموتات، مع تركيب وصيانة وضبط إشارة. اختار اللي يناسبك وكلمنا واتساب.",
  url: parseEnv(
    siteUrlSchema,
    // `URL` is provided by Netlify at build time.
    process.env.NEXT_PUBLIC_SITE_URL || process.env.URL || "http://localhost:3000",
  ),
} as const;
