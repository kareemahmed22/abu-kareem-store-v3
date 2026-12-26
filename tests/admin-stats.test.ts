import { describe, expect, it } from "vitest";

import { parseOwnerStats, parseRecentRegistrations } from "@/features/admin-stats/stats";
import { googleCallbackUrl } from "@/features/auth/google";

describe("parseOwnerStats", () => {
  it("maps the RPC row, coercing bigint strings", () => {
    expect(
      parseOwnerStats([
        {
          registered_count: "12",
          registered_last_7_days: 3,
          unique_visitors: 40,
          visits_today: 9,
          unique_visitors_today: 7,
          visits_last_7_days: 55,
          unique_visitors_last_7_days: 31,
        },
      ]),
    ).toEqual({
      registeredCount: 12,
      registeredLast7Days: 3,
      uniqueVisitors: 40,
      visitsToday: 9,
      uniqueVisitorsToday: 7,
      visitsLast7Days: 55,
      uniqueVisitorsLast7Days: 31,
    });
  });

  it("returns null for empty or malformed data", () => {
    expect(parseOwnerStats([])).toBeNull();
    expect(parseOwnerStats(null)).toBeNull();
    expect(parseOwnerStats([{ registered_count: -1 }])).toBeNull();
  });
});

describe("parseRecentRegistrations", () => {
  it("maps rows and drops malformed payloads", () => {
    expect(
      parseRecentRegistrations([
        {
          email: "a@example.com",
          full_name: "عميل",
          role: "customer",
          is_active: true,
          created_at: "2026-12-26T10:00:00Z",
        },
      ]),
    ).toEqual([
      {
        email: "a@example.com",
        fullName: "عميل",
        role: "customer",
        isActive: true,
        createdAt: "2026-12-26T10:00:00Z",
      },
    ]);
    expect(parseRecentRegistrations([{ role: "superuser" }])).toEqual([]);
    expect(parseRecentRegistrations(undefined)).toEqual([]);
  });
});

describe("googleCallbackUrl", () => {
  it("points at the callback and carries a safe next", () => {
    expect(googleCallbackUrl("https://abu-kareem-store.vercel.app")).toBe(
      "https://abu-kareem-store.vercel.app/auth/callback",
    );
    expect(googleCallbackUrl("https://abu-kareem-store.vercel.app", "/admin")).toBe(
      "https://abu-kareem-store.vercel.app/auth/callback?next=%2Fadmin",
    );
  });

  it("drops an off-site next", () => {
    expect(googleCallbackUrl("https://abu-kareem-store.vercel.app", "https://evil.example")).toBe(
      "https://abu-kareem-store.vercel.app/auth/callback",
    );
    expect(googleCallbackUrl("https://abu-kareem-store.vercel.app", "//evil.example")).toBe(
      "https://abu-kareem-store.vercel.app/auth/callback",
    );
  });
});
