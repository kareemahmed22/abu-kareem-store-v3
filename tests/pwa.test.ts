import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import manifest from "@/app/manifest";
import {
  installPromptMode,
  isIosSafari,
  isStandaloneDisplay,
} from "@/lib/pwa/install";

const root = process.cwd();

/** Width/height from a PNG IHDR chunk (bytes 16–24). */
function pngSize(relativePath: string): { width: number; height: number } {
  const bytes = readFileSync(join(root, relativePath));
  expect(bytes.subarray(1, 4).toString("ascii")).toBe("PNG");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe("web app manifest", () => {
  it("names the shop app in Arabic, RTL, standalone from the root", () => {
    const result = manifest();
    expect(result.name).toBe("محل أبو كريم");
    expect(result.short_name).toBe("أبو كريم");
    expect(result.description).toBeTruthy();
    expect(result.start_url).toBe("/");
    expect(result.scope).toBe("/");
    expect(result.display).toBe("standalone");
    expect(result.dir).toBe("rtl");
    expect(result.lang).toBe("ar-EG");
    expect(result.theme_color).toBe("#030d1d");
    expect(result.background_color).toBe("#030d1d");
  });

  it("ships 192, 512 and maskable 512 icons that exist at those sizes", () => {
    const icons = manifest().icons ?? [];
    expect(icons).toContainEqual(
      expect.objectContaining({ src: "/icons/icon-192.png", sizes: "192x192", purpose: "any" }),
    );
    expect(icons).toContainEqual(
      expect.objectContaining({ src: "/icons/icon-512.png", sizes: "512x512", purpose: "any" }),
    );
    expect(icons).toContainEqual(
      expect.objectContaining({
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        purpose: "maskable",
      }),
    );
    expect(pngSize("public/icons/icon-192.png")).toEqual({ width: 192, height: 192 });
    expect(pngSize("public/icons/icon-512.png")).toEqual({ width: 512, height: 512 });
    expect(pngSize("public/icons/icon-maskable-512.png")).toEqual({ width: 512, height: 512 });
    expect(pngSize("public/icons/apple-touch-icon.png")).toEqual({ width: 180, height: 180 });
  });
});

describe("install prompt visibility", () => {
  const base = {
    isStandalone: false,
    hasNativePrompt: false,
    isIosSafari: false,
    dismissed: false,
  };

  it("shows the native install button when the browser offers a prompt", () => {
    expect(installPromptMode({ ...base, hasNativePrompt: true })).toBe("native");
  });

  it("shows home-screen instructions on iOS Safari without a prompt API", () => {
    expect(installPromptMode({ ...base, isIosSafari: true })).toBe("instructions");
  });

  it("stays hidden once installed, after dismissal, or with no install path", () => {
    expect(installPromptMode({ ...base, isStandalone: true, hasNativePrompt: true })).toBe(
      "hidden",
    );
    expect(installPromptMode({ ...base, dismissed: true, isIosSafari: true })).toBe("hidden");
    expect(installPromptMode(base)).toBe("instructions");
  });

  it("prefers the native prompt over iOS instructions when both exist", () => {
    expect(
      installPromptMode({ ...base, hasNativePrompt: true, isIosSafari: true }),
    ).toBe("native");
  });
});

describe("iOS Safari detection", () => {
  const iphoneSafari =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
  const iphoneChrome =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0 Mobile/15E148 Safari/604.1";
  const ipadDesktopUa =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15";
  const androidChrome =
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0 Mobile Safari/537.36";

  it("recognizes iPhone Safari and touch iPads with a Mac user agent", () => {
    expect(isIosSafari(iphoneSafari)).toBe(true);
    expect(isIosSafari(ipadDesktopUa, 5)).toBe(true);
  });

  it("rejects iOS Chrome, desktop Mac Safari and Android Chrome", () => {
    expect(isIosSafari(iphoneChrome)).toBe(false);
    expect(isIosSafari(ipadDesktopUa, 0)).toBe(false);
    expect(isIosSafari(androidChrome)).toBe(false);
  });
});

describe("standalone detection", () => {
  it("accepts either the display-mode or the iOS navigator flag", () => {
    expect(isStandaloneDisplay(true, undefined)).toBe(true);
    expect(isStandaloneDisplay(false, true)).toBe(true);
    expect(isStandaloneDisplay(false, false)).toBe(false);
    expect(isStandaloneDisplay(false, undefined)).toBe(false);
  });
});

describe("install button placement", () => {
  it("sits first in the mobile drawer, above the nav links, with no dismiss X", () => {
    // The owner reported twice that he could not find it at the drawer
    // bottom (below the fold); keep it pinned under the «القائمة» header.
    const drawer = readFileSync(
      join(root, "src/components/layout/mobile-navigation.tsx"),
      "utf8",
    );
    const installAt = drawer.indexOf("<InstallAppButton");
    expect(installAt).toBeGreaterThan(drawer.indexOf("القائمة"));
    expect(installAt).toBeLessThan(drawer.indexOf("<NavLinks"));
    expect(drawer.slice(installAt, drawer.indexOf("/>", installAt))).toContain("hideDismiss");
    // Exactly one instance in the drawer — no second copy at the bottom.
    expect(drawer.match(/<InstallAppButton/g)).toHaveLength(1);
  });

  it("is visible from the first paint, without waiting for beforeinstallprompt", () => {
    const button = readFileSync(
      join(root, "src/components/pwa/install-app-button.tsx"),
      "utf8",
    );
    expect(button).toContain('useState<InstallPromptMode>("instructions")');
    expect(button).toContain("hideDismiss");
  });
});

describe("service worker safety rules", () => {
  const sw = readFileSync(join(root, "public/sw.js"), "utf8");

  it("never caches private, auth or API paths", () => {
    for (const prefix of [
      "/admin",
      "/login",
      "/account",
      "/technician",
      "/auth",
      "/reset-password",
      "/api",
    ]) {
      expect(sw).toContain(`"${prefix}"`);
    }
    expect(sw).toContain("isNeverCachePath(url.pathname)");
  });

  it("ignores non-GET and cross-origin requests", () => {
    expect(sw).toContain('request.method !== "GET"');
    expect(sw).toContain("url.origin !== self.location.origin");
  });

  it("is network-first for navigations with the offline page as fallback", () => {
    expect(sw).toContain('request.mode === "navigate"');
    expect(sw).toContain('const OFFLINE_URL = "/offline"');
    expect(sw).toContain("cache.match(OFFLINE_URL)");
  });

  it("precaches the offline page and app icons", () => {
    expect(sw).toContain('"/icons/icon-192.png"');
    expect(sw).toContain('"/icons/icon-maskable-512.png"');
    expect(sw).toContain("cache.addAll(PRECACHE_URLS)");
  });
});
