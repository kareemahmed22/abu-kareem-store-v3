import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

import { isProtectedPath } from "@/features/auth/access";

import { authCookieOptions } from "./cookies";
import type { Database } from "./database.types";
import { getSupabaseEnv, isSupabaseConfigured } from "./env";

const isAuthCookie = (name: string) => /^sb-.+-auth-token(\.\d+)?$/.test(name);

/**
 * Refreshes the session cookies before the page renders and turns visitors
 * without a valid token away early. Authorization happens again in each page.
 */
export async function updateSession(request: NextRequest) {
  if (!isSupabaseConfigured()) return NextResponse.next({ request });

  const hadSession = request.cookies.getAll().some(({ name }) => isAuthCookie(name));
  let response = NextResponse.next({ request });
  let cacheHeaders: Record<string, string> = {};

  const { url, publishableKey } = getSupabaseEnv();
  const supabase = createServerClient<Database>(url, publishableKey, {
    cookieOptions: authCookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        // Update the request too, so this render sees the new tokens.
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        // Responses carrying session cookies must never be cached.
        cacheHeaders = { ...cacheHeaders, ...headers };
        for (const [key, value] of Object.entries(cacheHeaders)) response.headers.set(key, value);
      },
    },
  });

  let verified = false;
  try {
    const { data } = await supabase.auth.getClaims();
    verified = Boolean(data?.claims);
  } catch {
    // Unverifiable means signed out.
  }

  const { pathname } = request.nextUrl;
  const isPageLoad = request.method === "GET" || request.method === "HEAD";
  if (verified || !isPageLoad || !isProtectedPath(pathname)) return response;

  const login = request.nextUrl.clone();
  login.pathname = "/login";
  login.search = "";
  login.searchParams.set("next", pathname);
  if (hadSession) login.searchParams.set("reason", "expired");

  const redirectResponse = NextResponse.redirect(login);
  // Keep any cookie removal made above.
  for (const cookie of response.cookies.getAll()) redirectResponse.cookies.set(cookie);
  for (const [key, value] of Object.entries(cacheHeaders)) redirectResponse.headers.set(key, value);
  return redirectResponse;
}
