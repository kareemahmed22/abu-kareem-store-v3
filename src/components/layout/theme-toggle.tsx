"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

export const THEME_STORAGE_KEY = "abu-kareem-theme";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => observer.disconnect();
}

function isLightSnapshot() {
  return document.documentElement.dataset.theme === "light";
}

/**
 * Dark/light switch. The initial theme is set before first paint by the
 * inline script in the root layout (saved choice, else system, else the
 * cinematic dark). Icons swap via CSS on `html[data-theme]` so there is
 * no hydration mismatch or flash.
 */
export function ThemeToggle() {
  const isLight = useSyncExternalStore(subscribe, isLightSnapshot, () => false);

  const toggle = () => {
    const next = isLight ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    document.documentElement.style.colorScheme = next;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Private mode etc.: theme still applies for this visit.
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isLight ? "تفعيل الوضع الليلي" : "تفعيل الوضع النهاري"}
      aria-pressed={isLight}
      className="flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-card/70 text-foreground shadow-card backdrop-blur transition-all hover:-translate-y-px hover:border-signal hover:text-signal"
    >
      <Sun aria-hidden="true" className="theme-icon-sun size-5" />
      <Moon aria-hidden="true" className="theme-icon-moon size-5" />
    </button>
  );
}
