import { describe, expect, it } from "vitest";

import { formatCurrency, formatDate, formatNumber } from "@/lib/utils/format";

describe("Egyptian Arabic formatting", () => {
  it("formats numbers with Arabic-Indic digits", () => {
    expect(formatNumber(25)).toBe("٢٥");
  });

  it("formats amounts in Egyptian pounds", () => {
    expect(formatCurrency(10)).toContain("ج.م");
  });

  it("formats dates in the Cairo time zone", () => {
    // 23:30 UTC on 31 December is already 1 January in Cairo.
    expect(formatDate(new Date("2026-12-31T23:30:00Z"))).toContain("يناير");
  });
});
