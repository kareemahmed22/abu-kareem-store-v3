import { z } from "zod";

/** Returns true for keys that bypass Row Level Security and must stay server-side. */
function isPrivilegedKey(key: string): boolean {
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

export const supabaseEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(1)
    .refine((key) => !isPrivilegedKey(key), "A secret/service_role key must never be public"),
});

export const siteUrlSchema = z.url({ protocol: /^https?$/ });

/** Parses env values; the error names the bad variables but never prints their values. */
export function parseEnv<T extends z.ZodType>(schema: T, values: unknown): z.infer<T> {
  const result = schema.safeParse(values);
  if (!result.success) {
    throw new Error(
      `Invalid environment variables (see .env.example):\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
