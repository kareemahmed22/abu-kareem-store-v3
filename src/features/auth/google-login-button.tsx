"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { isSupabaseConfigured } from "@/lib/supabase/env";

import { googleCallbackUrl } from "./google";
import { loginMessages } from "./messages";

/**
 * "الدخول بجوجل": hands off to Google through Supabase OAuth. The browser
 * client only starts the flow (PKCE verifier cookie); the session itself is
 * created server-side in `/auth/callback`, so tokens stay httpOnly.
 */
export function GoogleLoginButton({ next, disabled }: { next?: string; disabled?: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signInWithGoogle() {
    if (!isSupabaseConfigured()) {
      setError(loginMessages.unconfigured);
      return;
    }
    setPending(true);
    setError(null);
    // Loaded on click only: the Supabase browser client is heavy and most
    // visitors never press this button, so it stays out of the first load.
    const { createClient } = await import("@/lib/supabase/client");
    const supabase = createClient();
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: googleCallbackUrl(window.location.origin, next) },
    });
    // On success the browser navigates to Google; reaching here means failure.
    if (oauthError) {
      setPending(false);
      setError(loginMessages.googleFailed);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        size="lg"
        variant="outline"
        disabled={disabled || pending}
        onClick={signInWithGoogle}
      >
        <span aria-hidden="true" className="font-black text-signal">G</span>
        {pending ? "جارٍ التحويل لجوجل…" : "الدخول بجوجل"}
      </Button>
      <p role="alert" className="text-sm font-bold text-destructive empty:hidden">
        {error}
      </p>
    </div>
  );
}
