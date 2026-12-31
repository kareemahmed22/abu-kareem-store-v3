/**
 * Public Supabase settings, validated lazily so the app can build and run
 * before Supabase is configured. Variables are referenced statically so
 * Next.js can inline them in the browser.
 *
 * Validated by hand, not zod: this module ships to the browser (the Gmail
 * invite and visit tracker read it), and zod alone cost more than the rest
 * of those components combined. The zod schema in `lib/validations/env`
 * mirrors these rules for server-side parsing and tests.
 */

/** Returns true for keys that bypass Row Level Security and must stay server-side. */
export function isPrivilegedKey(key: string): boolean {
  if (key.startsWith("sb_secret_")) return true;

  // Legacy keys are JWTs whose payload carries the role.
  const payload = key.split(".")[1];
  if (!payload) return false;
  try {
    const decoded: unknown = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return (
      typeof decoded === "object" &&
      decoded !== null &&
      "role" in decoded &&
      decoded.role === "service_role"
    );
  } catch {
    return false;
  }
}

export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const problems: string[] = [];
  if (!url || !/^https?:\/\/[^\s]+$/.test(url)) problems.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!publishableKey) {
    problems.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  } else if (isPrivilegedKey(publishableKey)) {
    problems.push(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (a secret/service_role key must never be public)",
    );
  }
  if (problems.length > 0) {
    throw new Error(
      `Invalid environment variables (see .env.example): ${problems.join(", ")}`,
    );
  }
  return { url: url as string, publishableKey: publishableKey as string };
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
