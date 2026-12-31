import "@fontsource-variable/cairo";
import "./globals.css";

import type { Metadata, Viewport } from "next";

import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import { localeConfig } from "@/config/locale";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  // Absolute URLs for canonical/OG come from NEXT_PUBLIC_SITE_URL (or
  // Netlify's URL), so the preview sub-path and the real domain both work.
  metadataBase: new URL(siteConfig.url),
  title: { default: siteConfig.name, template: `%s | ${siteConfig.name}` },
  description: siteConfig.description,
  applicationName: siteConfig.nameEn,
  alternates: { canonical: "/" },
  // PWA: installable app (src/app/manifest.ts) with home-screen icons.
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: siteConfig.name,
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48", type: "image/x-icon" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    locale: "ar_EG",
    siteName: siteConfig.name,
    title: `${siteConfig.legalName} — ${siteConfig.category}`,
    description: siteConfig.description,
    url: "/",
    images: [
      {
        // JPEG (not WebP/SVG) so WhatsApp/Facebook render the logo card.
        url: "/images/abu-kareem-banner.jpg",
        width: 1200,
        height: 630,
        type: "image/jpeg",
        alt: "محل أبو كريم — رسيفرات وشاشات وأطباق، بيع وتركيب وصيانة",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${siteConfig.legalName} — ${siteConfig.category}`,
    description: siteConfig.description,
    images: ["/images/abu-kareem-banner.jpg"],
  },
  // Public pages are indexable; (auth) layout opts its pages out, and
  // robots.ts keeps crawlers away from admin/account/auth paths.
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef6ff" },
    { media: "(prefers-color-scheme: dark)", color: "#030d1d" },
  ],
  colorScheme: "dark light",
};

// Runs before first paint: saved choice wins, then the device setting,
// then the cinematic dark default. Keeps the toggle flash-free.
const themeInitScript = `(function(){try{var t=localStorage.getItem("abu-kareem-theme");if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";}document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;}catch(e){document.documentElement.dataset.theme="dark";}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={localeConfig.lang} dir={localeConfig.dir} data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
