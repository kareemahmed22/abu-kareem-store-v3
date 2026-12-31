import { describe, expect, it } from "vitest";

import { formatCurrency, formatDate, formatNumber } from "@/lib/utils/format";

describe("Egyptian Arabic formatting", () => {
  it("formats numbers with Arabic-Indic digits", () => {
    expect(formatNumber(25)).toBe("٢٥");
  });

  it("formats amounts in Egyptian pounds with clear Latin digits", () => {
    // Whole pounds: grouped, no trailing ".00", no bidi marks in the string.
    expect(formatCurrency(5050)).toBe("5,050 ج.م.");
    expect(formatCurrency(10)).toBe("10 ج.م.");
    expect(formatCurrency(0)).toBe("0 ج.م.");
  });

  it("keeps piasters at two decimals", () => {
    expect(formatCurrency(125.5)).toBe("125.50 ج.م.");
    expect(formatCurrency(125.05)).toBe("125.05 ج.م.");
  });

  it("formats dates in the Cairo time zone", () => {
    // 23:30 UTC on 31 December is already 1 January in Cairo.
    expect(formatDate(new Date("2026-12-31T23:30:00Z"))).toContain("يناير");
  });
});
