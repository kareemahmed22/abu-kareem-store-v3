import type { MetadataRoute } from "next";

import { siteConfig } from "@/config/site";

/**
 * Web app manifest: lets visitors install «محل أبو كريم» as an app.
 * Icons are generated from the shop logo (dish + «أبو كريم» wordmark on
 * navy) into public/icons/ as square versions; the maskable one keeps
 * the logo inside the launcher safe zone.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: siteConfig.legalName,
    short_name: siteConfig.name,
    description: siteConfig.description,
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    dir: "rtl",
    lang: "ar-EG",
    // The site's cinematic dark identity (globals.css --background).
    theme_color: "#030d1d",
    background_color: "#030d1d",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
