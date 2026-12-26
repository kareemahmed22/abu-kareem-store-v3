import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { authCookieOptions } from "./cookies";
import type { Database } from "./database.types";
import { getSupabaseEnv } from "./env";

/** Per-request Supabase client for Server Components, Server Actions and Route Handlers. */
export async function createClient() {
  const { url, publishableKey } = getSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, publishableKey, {
    cookieOptions: authCookieOptions,
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot write cookies. `src/proxy.ts` refreshes the
          // session before they render.
        }
      },
    },
  });
}
