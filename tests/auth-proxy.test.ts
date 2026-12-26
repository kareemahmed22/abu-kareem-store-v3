import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { authCookieOptions } from "@/lib/supabase/cookies";
import { updateSession } from "@/lib/supabase/proxy";

const { claims, clientOptions } = vi.hoisted(() => ({
  claims: vi.fn(),
  clientOptions: vi.fn(),
}));
vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, options: unknown) => {
    clientOptions(options);
    return { auth: { getClaims: claims } };
  },
}));

const request = (path: string, method = "GET") => new NextRequest(`http://localhost${path}`, { method });

function configure() {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
}

afterEach(() => {
  vi.unstubAllEnvs();
  claims.mockReset();
  clientOptions.mockReset();
});

describe("session proxy", () => {
  it("passes everything through when Supabase is not configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const response = await updateSession(request("/admin"));
    expect(response.status).toBe(200);
    expect(claims).not.toHaveBeenCalled();
  });

  it("redirects visitors from protected paths to login with next", async () => {
    configure();
    claims.mockResolvedValue({ data: null, error: new Error("no session") });
    const response = await updateSession(request("/admin"));
    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location")!).pathname).toBe("/login");
    expect(new URL(response.headers.get("location")!).searchParams.get("next")).toBe("/admin");
  });

  it("redirects visitors from /technician to login with next, but not the public directory", async () => {
    configure();
    claims.mockResolvedValue({ data: null, error: new Error("no session") });
    const response = await updateSession(request("/technician"));
    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location")!).searchParams.get("next")).toBe("/technician");
    expect((await updateSession(request("/technicians"))).status).toBe(200);
    expect((await updateSession(request("/technicians/ahmed"))).status).toBe(200);
  });

  it("marks an expired session", async () => {
    configure();
    claims.mockResolvedValue({ data: null, error: new Error("expired") });
    const req = new NextRequest("http://localhost/account", {
      headers: { cookie: "sb-abc-auth-token=stale" },
    });
    const location = new URL((await updateSession(req)).headers.get("location")!);
    expect(location.searchParams.get("reason")).toBe("expired");
  });

  it("never redirects /login, so there is no loop", async () => {
    configure();
    claims.mockResolvedValue({ data: null, error: null });
    expect((await updateSession(request("/login"))).status).toBe(200);
  });

  it("creates its client with the hardened session cookie options", async () => {
    configure();
    claims.mockResolvedValue({ data: { claims: { sub: "x" } }, error: null });
    await updateSession(request("/admin"));
    expect(clientOptions).toHaveBeenCalledWith(
      expect.objectContaining({ cookieOptions: authCookieOptions }),
    );
  });

  it("lets verified sessions through", async () => {
    configure();
    claims.mockResolvedValue({ data: { claims: { sub: "x" } }, error: null });
    expect((await updateSession(request("/admin"))).status).toBe(200);
  });

  it("treats a failing verification as signed out", async () => {
    configure();
    claims.mockRejectedValue(new Error("network"));
    expect((await updateSession(request("/admin"))).status).toBe(307);
  });

  it("does not redirect Server Action posts (the action checks itself)", async () => {
    configure();
    claims.mockResolvedValue({ data: null, error: null });
    expect((await updateSession(request("/admin", "POST"))).status).toBe(200);
  });
});
