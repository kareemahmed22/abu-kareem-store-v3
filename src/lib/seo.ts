import { businessDetails } from "@/config/business";
import { siteConfig } from "@/config/site";

/** Paths search engines must never crawl: account, admin and auth flows. */
export const disallowedPaths = ["/admin", "/login", "/account", "/auth", "/reset-password"] as const;

export function robotsRules() {
  return {
    rules: { userAgent: "*", allow: "/", disallow: [...disallowedPaths] },
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}

type SitemapEntry = {
  url: string;
  changeFrequency: "weekly" | "monthly";
  priority: number;
};

const staticPages: ReadonlyArray<{ path: string; changeFrequency: "weekly" | "monthly"; priority: number }> = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/products", changeFrequency: "weekly", priority: 0.9 },
  { path: "/services", changeFrequency: "monthly", priority: 0.8 },
  { path: "/technicians", changeFrequency: "monthly", priority: 0.8 },
  { path: "/finder", changeFrequency: "monthly", priority: 0.6 },
  { path: "/remote-finder", changeFrequency: "monthly", priority: 0.6 },
  { path: "/compare", changeFrequency: "monthly", priority: 0.5 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.7 },
  { path: "/privacy", changeFrequency: "monthly", priority: 0.3 },
];

export function buildSitemap(productSlugs: readonly string[], technicianSlugs: readonly string[]): SitemapEntry[] {
  return [
    ...staticPages.map(({ path, changeFrequency, priority }) => ({
      url: `${siteConfig.url}${path}`,
      changeFrequency,
      priority,
    })),
    ...productSlugs.map((slug) => ({
      url: `${siteConfig.url}/products/${slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...technicianSlugs.map((slug) => ({
      url: `${siteConfig.url}/technicians/${slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}

/** Store structured data. Only facts the owner supplied: no hours, no ratings. */
export function localBusinessJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Store",
    name: siteConfig.legalName,
    description: siteConfig.description,
    url: siteConfig.url,
    image: `${siteConfig.url}/images/abu-kareem-banner.jpg`,
    telephone: businessDetails.phone,
    address: {
      "@type": "PostalAddress",
      addressLocality: "قهبونة، مركز الحسينية",
      addressRegion: "محافظة الشرقية",
      addressCountry: "EG",
    },
    hasMap: businessDetails.mapUrl,
  };
}
