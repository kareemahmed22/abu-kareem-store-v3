import { parseEnv, supabaseEnvSchema } from "@/lib/validations/env";

/**
 * Validated lazily so the app can build and run before Supabase is configured.
 * Variables are referenced statically so Next.js can inline them in the browser.
 */
export function getSupabaseEnv() {
  const env = parseEnv(supabaseEnvSchema, {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });

  return {
    url: env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  };
}

/**
 * False until both public variables are set. The public site works without
 * them; protected areas stay closed.
 */
export function isSupabaseConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
