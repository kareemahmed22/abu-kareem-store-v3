import { createBrowserClient } from "@supabase/ssr";

import type { Database } from "./database.types";
import { getSupabaseEnv } from "./env";

/**
 * Supabase client for Client Components. Session cookies are httpOnly (see
 * `cookies.ts`), so it has no session and acts as the public (anon) role: do not build
 * authentication on it. Its one use is sending a picture to Storage with a one-file
 * upload permission issued by a Server Action (`requestImageUpload`).
 */
export function createClient(options?: { fetch?: typeof fetch }) {
  const { url, publishableKey } = getSupabaseEnv();
  return createBrowserClient<Database>(url, publishableKey, options?.fetch ? { global: { fetch: options.fetch } } : undefined);
}
