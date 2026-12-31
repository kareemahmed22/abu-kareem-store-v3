import { z } from "zod";

import { isPrivilegedKey } from "@/lib/supabase/env";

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
