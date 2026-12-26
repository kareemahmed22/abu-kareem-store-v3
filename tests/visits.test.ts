import { describe, expect, it } from "vitest";

import {
  normalizeVisitPath,
  parseSessionPaths,
  shouldCountVisit,
  validVisitorId,
} from "@/features/visits/visits";

describe("validVisitorId", () => {
  it("accepts a uuid and rejects anything else", () => {
    expect(validVisitorId("123e4567-e89b-42d3-a456-426614174000")).toBe(
      "123e4567-e89b-42d3-a456-426614174000",
    );
    expect(validVisitorId("not-a-uuid")).toBeNull();
    expect(validVisitorId(null)).toBeNull();
    expect(validVisitorId(42)).toBeNull();
  });
});

describe("normalizeVisitPath", () => {
  it("keeps plain paths and drops query strings and hashes", () => {
    expect(normalizeVisitPath("/products")).toBe("/products");
    expect(normalizeVisitPath("/products?q=رسيفر")).toBe("/products");
    expect(normalizeVisitPath("/#top")).toBe("/");
  });

  it("rejects external or oversized paths", () => {
    expect(normalizeVisitPath("https://example.com/")).toBeNull();
    expect(normalizeVisitPath(`/${"a".repeat(250)}`)).toBeNull();
    expect(normalizeVisitPath(undefined)).toBeNull();
  });
});

describe("parseSessionPaths", () => {
  it("reads stored paths and survives corrupt data", () => {
    expect(parseSessionPaths('["/","/products"]')).toEqual(["/", "/products"]);
    expect(parseSessionPaths("not json")).toEqual([]);
    expect(parseSessionPaths(null)).toEqual([]);
    expect(parseSessionPaths('["/", 5]')).toEqual(["/"]);
  });
});

describe("shouldCountVisit", () => {
  it("counts a page once per session", () => {
    expect(shouldCountVisit({ pathname: "/", sessionPaths: [] })).toBe("/");
    expect(shouldCountVisit({ pathname: "/", sessionPaths: ["/"] })).toBeNull();
    expect(shouldCountVisit({ pathname: "/products", sessionPaths: ["/"] })).toBe("/products");
  });

  it("respects Do Not Track", () => {
    expect(shouldCountVisit({ pathname: "/", sessionPaths: [], doNotTrack: "1" })).toBeNull();
    expect(shouldCountVisit({ pathname: "/", sessionPaths: [], doNotTrack: "0" })).toBe("/");
  });
});
