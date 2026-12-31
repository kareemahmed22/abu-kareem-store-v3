import type { BrowserContext } from "@playwright/test";

export const MOCK_PORT = Number(process.env.MOCK_PORT ?? 54399);
export const MOCK_URL = `http://127.0.0.1:${MOCK_PORT}`;
export const MOCK_API_KEY = "sb_publishable_e2e_mock_key";
/** Cookie name used by @supabase/ssr: `sb-<first label of the host>-auth-token`. */
export const SESSION_COOKIE = "sb-127-auth-token";
/** Only exists in the mock; this is not a real credential. */
export const PASSWORD = "mock-only-Password-1";

export type Stats = Record<"password" | "refresh" | "user" | "logout" | "profile" | "jwks" | "badApiKey", number>;

async function call<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${MOCK_URL}/__control/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`mock ${path} failed: ${response.status}`);
  return (await response.json()) as T;
}

export const mock = {
  reset: () => call<unknown>("reset", {}),
  config: (config: {
    alg?: "ES256" | "HS256";
    ttl?: number;
    ttlOnce?: number;
    profileError?: boolean;
    rejectRefresh?: boolean;
    captchaRequired?: boolean;
    uploadDelayMs?: number;
  }) =>
    call<unknown>("config", config),
  addUser: (user: {
    email: string;
    role?: string;
    is_active?: boolean;
    full_name?: string | null;
    profile?: boolean;
  }) => call<{ id: string }>("users", { password: PASSWORD, ...user }),
  setProfile: (email: string, changes: { role?: string; is_active?: boolean }) =>
    call<unknown>("profile", { email, ...changes }),
  revokeRefreshTokens: () => call<unknown>("revoke-refresh-tokens", {}),
  forge: (email: string, ttl?: number) =>
    call<{ token: string; user: unknown }>("forge", { email, ttl }),
  stats: () => call<Stats>("stats"),
  accounts: () =>
    call<Array<{ id: string; email: string; role: string | null; is_active: boolean | null }>>(
      "accounts",
    ),
  catalog: () =>
    call<{
      products: Array<Record<string, unknown>>;
      technicians: Array<Record<string, unknown>>;
      changeRequests: Array<Record<string, unknown>>;
      images: Array<Record<string, unknown>>;
      objects: string[];
      tickets: Array<{ path: string; used: boolean }>;
      writes: { products: number; technicians: number; images: number; uploads: number; removals: number; denied: number; tickets: number };
    }>("catalog"),
  addProduct: (product: Record<string, unknown>) => call<{ id: string }>("products", product),
  addTechnician: (technician: Record<string, unknown>) => call<{ id: string }>("technicians", technician),
  addImage: (image: { product_id: string; storage_path: string; alt_text?: string; display_order?: number; store?: boolean }) =>
    call<unknown>("images", image),
  failStorage: (on: string | null) => call<unknown>("fail-storage", { on }),
  lastCaptchaToken: () => call<{ token: string | null }>("last-captcha").then((r) => r.token),
};

export const users = {
  owner: "owner@e2e.test",
  admin: "admin@e2e.test",
  staff: "staff@e2e.test",
  customer: "customer@e2e.test",
  inactive: "inactive@e2e.test",
  noProfile: "noprofile@e2e.test",
};

/** Fresh mock state with one user per interesting case. */
export async function seed() {
  await mock.reset();
  await mock.addUser({ email: users.owner, role: "owner", full_name: "المالك" });
  await mock.addUser({ email: users.admin, role: "admin", full_name: "المدير" });
  await mock.addUser({ email: users.staff, role: "staff" });
  await mock.addUser({ email: users.customer, role: "customer" });
  await mock.addUser({ email: users.inactive, role: "admin", is_active: false });
  await mock.addUser({ email: users.noProfile, profile: false });
}

/** Writes a session cookie the way @supabase/ssr does (base64url, `base64-` prefix). */
export async function setSessionCookie(
  context: BrowserContext,
  baseURL: string,
  session: { access_token: string; user: unknown; expires_at?: number },
) {
  const value = {
    access_token: session.access_token,
    refresh_token: "not-a-real-refresh-token",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: session.expires_at ?? Math.floor(Date.now() / 1000) + 3600,
    user: session.user,
  };
  await context.addCookies([
    {
      name: SESSION_COOKIE,
      value: `base64-${Buffer.from(JSON.stringify(value)).toString("base64url")}`,
      url: baseURL,
      httpOnly: true,
    },
  ]);
}
