"use client";

import { useEffect, useRef, useState } from "react";

import { Check, Link2, Share2 } from "lucide-react";

import { buildShareText, shareTitle, whatsappShareHref } from "@/lib/share";
import { cn } from "@/lib/utils";

/**
 * «شارك الموقع» pill + copy-link pill.
 * Native share sheet when available (the banner preview comes from the
 * page's Open Graph tags), otherwise WhatsApp with the ready text.
 * The shared URL is the page canonical, so it stays correct under the
 * GitHub Pages preview sub-path and on the real domain later.
 */
export function ShareSiteButton({ className }: { className?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function siteUrl(): string {
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    return canonical?.href || window.location.href.split(/[?#]/)[0] || window.location.href;
  }

  async function share() {
    const url = siteUrl();
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: shareTitle, text: buildShareText(url), url });
        return;
      } catch (error) {
        // User closed the sheet: do nothing. Any other failure falls
        // through to WhatsApp below.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    window.open(whatsappShareHref(url), "_blank", "noopener,noreferrer");
  }

  async function copy() {
    const url = siteUrl();
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const area = document.createElement("textarea");
      area.value = url;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2200);
  }

  const pill =
    "btn-shine inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3.5 text-sm font-black transition-transform active:scale-95 sm:px-4";

  return (
    <span className={cn("inline-flex flex-wrap items-center gap-2", className)}>
      <button
        type="button"
        onClick={share}
        aria-label="شارك موقع محل أبو كريم"
        className={cn(
          pill,
          "animate-share-glow bg-gradient-to-l from-amber-300 to-amber-500 text-[#3a2703] shadow-[0_10px_30px_-10px_rgb(245_197_66/0.7)]",
        )}
      >
        <Share2 aria-hidden="true" className="size-4" />
        شارك الموقع
      </button>
      <button
        type="button"
        onClick={copy}
        aria-label="انسخ رابط الموقع"
        className={cn(
          pill,
          "border border-white/25 bg-white/5 backdrop-blur transition-colors hover:border-signal/60",
          copied && "border-emerald-400/70 text-emerald-300",
        )}
      >
        {copied ? (
          <Check aria-hidden="true" className="size-4" />
        ) : (
          <Link2 aria-hidden="true" className="size-4 text-signal" />
        )}
        <span aria-live="polite">{copied ? "اتنسخ ✓" : "نسخ الرابط"}</span>
      </button>
    </span>
  );
}
