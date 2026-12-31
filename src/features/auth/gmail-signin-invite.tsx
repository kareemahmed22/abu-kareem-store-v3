"use client";

import { Mail, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { isSupabaseConfigured } from "@/lib/supabase/env";

import { getSignedInState } from "./actions";
import { GoogleLoginButton } from "./google-login-button";

export const GMAIL_INVITE_DISMISSED_KEY = "abu-kareem-gmail-invite-dismissed-at";
/** A dismissed invitation stays away for a month, not just the session. */
export const GMAIL_INVITE_DISMISS_DAYS = 30;

export function gmailInviteDismissed(stored: string | null, now: number): boolean {
  const dismissedAt = Number(stored);
  if (!Number.isFinite(dismissedAt) || dismissedAt <= 0) return false;
  return now - dismissedAt < GMAIL_INVITE_DISMISS_DAYS * 24 * 60 * 60 * 1000;
}

// One probe per page load, however often the shell re-renders. A full reload
// (including coming back from Google) probes again, so a fresh sign-in is
// never greeted with the invitation.
let signedInProbe: Promise<boolean> | null = null;
function probeSignedIn(): Promise<boolean> {
  signedInProbe ??= getSignedInState()
    .then((state) => state.signedIn)
    .catch(() => true); // If we cannot tell, do not nag.
  return signedInProbe;
}

function rememberDismissal() {
  try {
    window.localStorage.setItem(GMAIL_INVITE_DISMISSED_KEY, String(Date.now()));
  } catch {
    // Private mode without storage: the invitation simply closes for now.
  }
}

/**
 * A light "sign in with Gmail" invitation at the start of the experience:
 * homepage only, anonymous visitors only, a small card above the mobile
 * action bar that never blocks browsing (no overlay, no focus steal).
 * Closing it — or tapping through to Google — keeps it away for
 * GMAIL_INVITE_DISMISS_DAYS days.
 */
export function GmailSignInInvite() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (pathname !== "/" || !isSupabaseConfigured()) return;
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(GMAIL_INVITE_DISMISSED_KEY);
    } catch {
      stored = null;
    }
    if (gmailInviteDismissed(stored, Date.now())) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void probeSignedIn().then((signedIn) => {
      if (cancelled || signedIn) return;
      // Let the page settle first; the invitation is a guest, not a gate.
      timer = setTimeout(() => {
        if (!cancelled) setVisible(true);
      }, 1200);
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [pathname]);

  if (!visible || pathname !== "/") return null;

  const dismiss = () => {
    rememberDismissal();
    setVisible(false);
  };

  return (
    <section
      aria-label="دعوة التسجيل بجيميل"
      className="card-glass fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-sm overflow-hidden rounded-3xl border border-white/10 bg-card/95 text-card-foreground shadow-raised motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 sm:inset-x-auto sm:end-5 sm:bottom-5 sm:mx-0 sm:w-[22rem]"
    >
      <div aria-hidden="true" className="bg-signal-gold-line h-1" />
      <div className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-signal/40 bg-signal-soft text-signal">
            <Mail aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-extrabold">أهلًا بيك في محل أبو كريم</h2>
            <p className="text-sm text-muted-foreground">
              سجّل بجيميل في ثانية، من غير كلمة مرور جديدة، وحسابك يبقى جاهز عندنا.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="-mt-1 -me-1 shrink-0"
            aria-label="إغلاق دعوة التسجيل"
            onClick={dismiss}
          >
            <X aria-hidden="true" className="size-5" />
          </Button>
        </div>
        {/* Tapping through to Google also counts as answered: no re-nagging. */}
        <div onClickCapture={rememberDismissal}>
          <GoogleLoginButton />
        </div>
        <Button type="button" variant="ghost" size="sm" className="w-fit self-center" onClick={dismiss}>
          مش دلوقتي، كمّل تصفح
        </Button>
      </div>
    </section>
  );
}
