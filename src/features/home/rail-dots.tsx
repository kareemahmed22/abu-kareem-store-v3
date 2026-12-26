"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

/**
 * Scroll indicators for a horizontal snap rail (mobile only; the rail is
 * a grid on desktop). Tracks the rail's scroll position with rAF and lets
 * a tap glide to that card. RTL-aware via scrollLeft magnitude.
 */
export function RailDots({ targetId, count, label }: { targetId: string; count: number; label: string }) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const rail = document.getElementById(targetId);
    if (!rail) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = rail.scrollWidth - rail.clientWidth;
      if (max <= 0) return setActive(0);
      const progress = Math.min(1, Math.abs(rail.scrollLeft) / max);
      setActive(Math.round(progress * (count - 1)));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    rail.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      rail.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [targetId, count]);

  function go(index: number) {
    const rail = document.getElementById(targetId);
    const card = rail?.children[index] as HTMLElement | undefined;
    card?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
  }

  if (count < 2) return null;
  return (
    <div className="mt-3 flex items-center justify-center gap-1.5 lg:hidden" role="tablist" aria-label={label}>
      {Array.from({ length: count }, (_, index) => (
        <button
          key={index}
          type="button"
          role="tab"
          aria-selected={active === index}
          aria-label={`${label} ${index + 1}`}
          onClick={() => go(index)}
          className="flex min-h-11 min-w-6 items-center justify-center"
        >
          <span
            className={cn(
              "h-2 rounded-full transition-all duration-300",
              active === index ? "w-7 bg-signal shadow-[0_0_12px_rgb(56_214_245/0.8)]" : "w-2 bg-muted-foreground/40",
            )}
          />
        </button>
      ))}
    </div>
  );
}
