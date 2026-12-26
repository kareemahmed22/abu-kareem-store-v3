import type { CookieOptionsWithName } from "@supabase/ssr";

/**
 * Options for the Supabase session cookies, shared by every server-side client.
 *
 * - `httpOnly`: scripts on the page cannot read the tokens, so an XSS bug cannot
 *   copy the session and use it elsewhere. It does NOT stop injected script from
 *   making requests as the signed-in user while the page is open: the browser
 *   attaches the cookie to same-origin requests by itself. Avoiding XSS, the
 *   Server Actions origin check and per-request authorization cover that.
 *   This is also why `client.ts` (the browser client) cannot see the session; the
 *   app does all authentication on the server.
 * - `secure`: HTTPS only in production. Browsers still accept it on localhost.
 */
export const authCookieOptions = {
  path: "/",
  sameSite: "lax",
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
} satisfies CookieOptionsWithName;
