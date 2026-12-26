import { describe, expect, it } from "vitest";

import { resolveSiteUrl } from "@/config/site";
import { buildSitemap, disallowedPaths, localBusinessJsonLd, robotsRules } from "@/lib/seo";

describe("resolveSiteUrl", () => {
  it("prefers the explicit site URL", () => {
    expect(
      resolveSiteUrl({
        NEXT_PUBLIC_SITE_URL: "https://abu-kareem-store.vercel.app",
        VERCEL_PROJECT_PRODUCTION_URL: "other.vercel.app",
      }),
    ).toBe("https://abu-kareem-store.vercel.app");
  });

  it("falls back to the Vercel production domain with https", () => {
    expect(resolveSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "abu-kareem-store.vercel.app" })).toBe(
      "https://abu-kareem-store.vercel.app",
    );
  });

  it("falls back to Netlify URL, then localhost for dev", () => {
    expect(resolveSiteUrl({ URL: "https://example.netlify.app" })).toBe("https://example.netlify.app");
    expect(resolveSiteUrl({})).toBe("http://localhost:3000");
  });
});

describe("robots", () => {
  it("allows the public site and blocks account/admin/auth paths", () => {
    const robots = robotsRules();
    expect(robots.rules.allow).toBe("/");
    expect(robots.rules.disallow).toEqual([...disallowedPaths]);
    expect(disallowedPaths).toContain("/admin");
    expect(disallowedPaths).toContain("/login");
    expect(robots.sitemap).toMatch(/\/sitemap\.xml$/);
  });
});

describe("sitemap", () => {
  it("includes static pages plus product and technician slugs", () => {
    const entries = buildSitemap(["receiver-4k"], ["karim-ahmed"]);
    const urls = entries.map((entry) => entry.url);
    expect(urls.some((url) => url.endsWith("/products"))).toBe(true);
    expect(urls.some((url) => url.endsWith("/products/receiver-4k"))).toBe(true);
    expect(urls.some((url) => url.endsWith("/technicians/karim-ahmed"))).toBe(true);
    expect(urls.some((url) => url.includes("/admin"))).toBe(false);
  });

  it("works with no catalog at all", () => {
    expect(buildSitemap([], []).length).toBeGreaterThan(0);
  });
});

describe("local business structured data", () => {
  it("carries only real shop facts", () => {
    const data = localBusinessJsonLd();
    expect(data["@type"]).toBe("Store");
    expect(data.name).toBe("محل أبو كريم");
    expect(data.telephone).toBe("+201148054555");
    expect(data.address.addressRegion).toBe("محافظة الشرقية");
    expect(data).not.toHaveProperty("openingHours");
    expect(data).not.toHaveProperty("aggregateRating");
  });
});
