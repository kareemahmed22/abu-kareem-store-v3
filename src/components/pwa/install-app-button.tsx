"use client";

import { useEffect, useRef, useState } from "react";

import { Download, Share, SquarePlus, X } from "lucide-react";

import {
  INSTALL_DISMISSED_KEY,
  installPromptMode,
  isIosSafari,
  isStandaloneDisplay,
  type InstallPromptMode,
} from "@/lib/pwa/install";
import { cn } from "@/lib/utils";

/** The deferred install event Chromium fires; not in the DOM lib types. */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/**
 * «ثبّت التطبيق» pill (footer and the top of the mobile drawer).
 *
 * Visible from the first paint — it never waits for `beforeinstallprompt`:
 * the initial mode is the instructions panel, and if Chromium later offers
 * a native prompt the same pill switches to opening it. A past dismissal
 * is deliberately not read back, so the button is always findable; closing
 * it with the X hides it for the current visit only. It disappears for
 * good only once the app runs installed (standalone display).
 *
 * `hideDismiss` drops the X where the pill must not vanish by accident
 * (the mobile drawer); the footer keeps it.
 */
export function InstallAppButton({
  className,
  hideDismiss = false,
}: {
  className?: string;
  hideDismiss?: boolean;
}) {
  const [mode, setMode] = useState<InstallPromptMode>("instructions");
  const [showSteps, setShowSteps] = useState(false);
  const deferredPrompt = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const standalone = isStandaloneDisplay(
      window.matchMedia("(display-mode: standalone)").matches,
      (navigator as Navigator & { standalone?: boolean }).standalone,
    );
    const iosSafari = isIosSafari(navigator.userAgent, navigator.maxTouchPoints);

    const refresh = () =>
      setMode(
        installPromptMode({
          isStandalone: standalone,
          hasNativePrompt: deferredPrompt.current !== null,
          isIosSafari: iosSafari,
          // Never read back: the owner asked for this button twice and
          // could not find it, so it stays put until the app is installed.
          dismissed: false,
        }),
      );
    refresh();

    const onBeforeInstallPrompt = (event: Event) => {
      // Keep the browser's own mini-infobar away; our pill is the entry.
      event.preventDefault();
      deferredPrompt.current = event as BeforeInstallPromptEvent;
      refresh();
    };
    const onAppInstalled = () => {
      deferredPrompt.current = null;
      setMode("hidden");
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  function dismiss() {
    try {
      window.localStorage.setItem(INSTALL_DISMISSED_KEY, "1");
    } catch {
      // Private mode: hiding for this visit is enough.
    }
    setShowSteps(false);
    setMode("hidden");
  }

  async function install() {
    const promptEvent = deferredPrompt.current;
    if (!promptEvent) return;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    // The deferred event is single-use either way.
    deferredPrompt.current = null;
    if (outcome === "accepted") {
      setMode("hidden");
    } else {
      // Declined the native prompt: don't nag again.
      dismiss();
    }
  }

  if (mode === "hidden") return null;

  return (
    <span className={cn("inline-flex flex-col items-start gap-2", className)}>
      <span className="inline-flex items-center gap-1">
        <button
          type="button"
          onClick={mode === "native" ? install : () => setShowSteps((open) => !open)}
          aria-expanded={mode === "instructions" ? showSteps : undefined}
          className="btn-shine inline-flex min-h-11 items-center gap-1.5 rounded-full border border-signal/50 bg-signal/10 px-4 text-sm font-extrabold text-signal transition-transform hover:bg-signal/20 active:scale-95"
        >
          <Download aria-hidden="true" className="size-4" />
          ثبّت التطبيق
        </button>
        {!hideDismiss && (
          <button
            type="button"
            onClick={dismiss}
            aria-label="إخفاء زر تثبيت التطبيق"
            className="inline-flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        )}
      </span>
      {mode === "instructions" && showSteps && (
        <span className="w-full max-w-xs rounded-2xl border border-white/15 bg-white/5 p-4 text-sm font-bold text-muted-foreground">
          عشان تثبّت تطبيق أبو كريم:
          <span className="mt-2 flex items-center gap-2">
            <Share aria-hidden="true" className="size-4 shrink-0 text-signal" />
            أندرويد: دوس النقط التلاتة فوق في كروم
          </span>
          <span className="mt-1 flex items-center gap-2">
            <SquarePlus aria-hidden="true" className="size-4 shrink-0 text-signal" />
            واختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»
          </span>
          <span className="mt-1 block">آيفون: دوس «مشاركة» في Safari وبعدين «إضافة إلى الشاشة الرئيسية».</span>
        </span>
      )}
    </span>
  );
}
