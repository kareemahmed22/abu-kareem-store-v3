import { parseEnv, siteUrlSchema } from "@/lib/validations/env";

type SiteUrlEnv = {
  NEXT_PUBLIC_SITE_URL?: string;
  VERCEL_PROJECT_PRODUCTION_URL?: string;
  URL?: string;
};

/**
 * Canonical site URL. Explicit config wins, then Vercel's production domain
 * (bare host, no scheme), then Netlify's URL, then localhost for dev only.
 */
export function resolveSiteUrl(env: SiteUrlEnv): string {
  const candidate =
    env.NEXT_PUBLIC_SITE_URL ||
    (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : "") ||
    env.URL ||
    "http://localhost:3000";
  return parseEnv(siteUrlSchema, candidate);
}

export const siteConfig = {
  name: "أبو كريم",
  legalName: "محل أبو كريم",
  nameEn: "Abu Kareem",
  category: "دش ورسيفرات وشاشات",
  categoryEn: "Satellite & Electronics Solutions",
  description:
    "محل أبو كريم في قهبونة، مركز الحسينية، الشرقية: رسيفرات وشاشات وأطباق دش وريموتات، بيع وتركيب وصيانة وضبط إشارة. اختار اللي يناسبك وكلمنا واتساب.",
  url: resolveSiteUrl({
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
    URL: process.env.URL,
  }),
} as const;
