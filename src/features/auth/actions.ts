"use server";

import { redirect } from "next/navigation";

import { getHcaptchaSiteKey } from "@/lib/captcha";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

import { destinationAfterLogin, identityFromClaims, toSessionState } from "./access";
import { logLoginFailure } from "./log";
import { loginErrorMessage, loginMessages } from "./messages";
import { readProfile } from "./profile";
import { captchaTokenSchema, type LoginState, loginSchema } from "./schema";

export async function signIn(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const rawEmail = formData.get("email");
  const email = typeof rawEmail === "string" ? rawEmail.slice(0, 320) : "";

  const input = loginSchema.safeParse({ email, password: formData.get("password") ?? "" });
  if (!input.success) {
    const fieldErrors: LoginState["fieldErrors"] = {};
    for (const issue of input.error.issues) {
      const field = issue.path[0] === "email" ? "email" : "password";
      fieldErrors[field] ??= issue.message;
    }
    return { email, fieldErrors };
  }
  if (!isSupabaseConfigured()) return { email, error: loginMessages.unconfigured };

  // hCaptcha is enforced only when a site key is configured (the shop owner
  // turned captcha protection off in Supabase). With a key, the token is
  // checked here as well as in the form, and is passed on, never logged.
  let captchaToken: string | undefined;
  if (getHcaptchaSiteKey()) {
    const captcha = captchaTokenSchema.safeParse(formData.get("captchaToken"));
    if (!captcha.success) {
      logLoginFailure("captcha", { reason: "missing" });
      return { email, error: loginMessages.captchaRequired };
    }
    captchaToken = captcha.data;
  }

  let destination: string;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      ...input.data,
      options: captchaToken ? { captchaToken } : undefined,
    });
    if (error) {
      logLoginFailure("sign_in", error);
      return { email, error: loginErrorMessage(error) };
    }

    const profile = await readProfile(supabase, data.user.id);
    if (profile.error) logLoginFailure("profile", profile.error);
    const state = toSessionState({ id: data.user.id, email: data.user.email ?? null }, profile);
    if (state.status !== "active") {
      logLoginFailure("access", { reason: state.status });
      // Do not leave a session behind for an account that may not use it.
      await supabase.auth.signOut({ scope: "local" });
      const reason =
        state.status === "inactive"
          ? loginMessages.inactive
          : state.status === "no-profile"
            ? loginMessages.noProfile
            : loginMessages.unavailable;
      return { email, error: reason };
    }
    destination = destinationAfterLogin(state.user.role, formData.get("next"));
  } catch (error) {
    // Log only the error class: the request holds the password.
    logLoginFailure("exception", { name: error instanceof Error ? error.name : undefined });
    return { email, error: loginMessages.unknown };
  }

  // Outside `try`: `redirect` works by throwing.
  redirect(destination);
}

/**
 * Soft probe for the Gmail invitation on the homepage: is anyone signed in?
 * Claims only, no profile read and no data returned, so it can never leak
 * who the visitor is. Anyone with a verified session counts as signed in,
 * whatever their role or activation.
 */
export async function getSignedInState(): Promise<{ signedIn: boolean }> {
  if (!isSupabaseConfigured()) return { signedIn: false };
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    return { signedIn: identityFromClaims(data?.claims) !== null };
  } catch {
    // If we cannot tell, say signed in: the invitation stays hidden.
    return { signedIn: true };
  }
}

export async function signOut() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    // `local` ends this device's session and clears its cookies even offline.
    await supabase.auth.signOut({ scope: "local" });
  }
  redirect("/login?reason=signed-out");
}
