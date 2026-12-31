import { describe, expect, it } from "vitest";

import {
  parseTags,
  parseTechnicianForm,
  tagsToInput,
  technicianMessages,
} from "@/features/admin-technicians/schema";

const valid = {
  name: "أحمد علي",
  slug: "",
  email: "",
  phone: "01012345678",
  whatsapp: "",
  description: "",
  specialties: "استقبال القنوات\nصيانة الدش",
  serviceAreas: "القاهرة، الجيزة",
  sortOrder: "",
  status: "draft",
  active: "active",
};
const parse = (changes: Partial<Record<keyof typeof valid, string>> = {}) =>
  parseTechnicianForm({ ...valid, ...changes });

describe("parseTags", () => {
  it("splits on newlines, commas (Latin and Arabic), semicolons; trims; drops empties and duplicates", () => {
    expect(parseTags(" a ,b،c;d\n\ne\r\n a  ")).toEqual({ ok: true, items: ["a", "b", "c", "d", "e"] });
  });

  it("collapses inner whitespace and strips control characters", () => {
    expect(parseTags("استقبال   القنوات\u0007x")).toEqual({ ok: true, items: ["استقبال القنوات x"] });
  });

  it("refuses nothing, too many, and too long", () => {
    expect(parseTags(" , \n ")).toEqual({ ok: false, reason: "empty" });
    expect(parseTags(Array.from({ length: 11 }, (_, i) => `t${i}`).join("\n"))).toEqual({ ok: false, reason: "too-many" });
    expect(parseTags("x".repeat(61))).toEqual({ ok: false, reason: "too-long" });
  });

  it("accepts exactly ten items and exactly sixty characters", () => {
    expect(parseTags(Array.from({ length: 10 }, (_, i) => `t${i}`).join("\n")).ok).toBe(true);
    expect(parseTags("x".repeat(60)).ok).toBe(true);
  });

  it("round-trips through the textarea form", () => {
    expect(parseTags(tagsToInput(["a b", "c"]))).toEqual({ ok: true, items: ["a b", "c"] });
  });
});

describe("parseTechnicianForm", () => {
  it("accepts a complete form and normalises it", () => {
    const result = parse({ phone: "+20 10 1234 5678", whatsapp: "٠١١١٢٣٤٥٦٧٨", description: "  نبذة  ", sortOrder: "7", status: "published" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toEqual({
      name: "أحمد علي",
      slug: null,
      email: null,
      phone: "01012345678",
      whatsapp: "01112345678",
      description: "نبذة",
      specialties: ["استقبال القنوات", "صيانة الدش"],
      serviceAreas: ["القاهرة", "الجيزة"],
      sortOrder: 7,
      isPublished: true,
      isActive: true,
    });
  });

  it("defaults: blank slug is null, blank sort order is 0, blank WhatsApp and description are null", () => {
    const result = parse();
    expect(result.ok && [result.data.slug, result.data.sortOrder, result.data.whatsapp, result.data.description]).toEqual([null, 0, null, null]);
  });

  it("requires a name, a phone, one specialty and one area", () => {
    const result = parse({ name: "  ", phone: "", specialties: "", serviceAreas: " , " });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors).toMatchObject({
      name: technicianMessages.nameRequired,
      phone: technicianMessages.phoneRequired,
      specialties: technicianMessages.specialtiesRequired,
      serviceAreas: technicianMessages.serviceAreasRequired,
    });
  });

  it("echoes the typed values back so the form is not wiped", () => {
    const result = parse({ name: "", phone: "123" });
    expect(!result.ok && result.values.phone).toBe("123");
  });

  it.each(["0101234567", "01312345678", "abc", "+441234567890"])("rejects phone %s", (phone) => {
    const result = parse({ phone });
    expect(!result.ok && result.fieldErrors.phone).toBe(technicianMessages.phoneInvalid);
  });

  it("rejects an invalid WhatsApp number but allows none", () => {
    const bad = parse({ whatsapp: "12345" });
    expect(!bad.ok && bad.fieldErrors.whatsapp).toBe(technicianMessages.whatsappInvalid);
    expect(parse({ whatsapp: "" }).ok).toBe(true);
  });

  it.each(["Ahmed Ali", "-ahmed", "ahmed-", "a--b", "أحمد", "a_b", "a/b", "../x"])("rejects slug %j", (slug) => {
    const result = parse({ slug });
    expect(!result.ok && result.fieldErrors.slug).toBe(technicianMessages.slugInvalid);
  });

  it("accepts a typed slug, lower-casing it, and rejects one over 80 characters", () => {
    const ok = parse({ slug: "Ahmed-Ali-2" });
    expect(ok.ok && ok.data.slug).toBe("ahmed-ali-2");
    const long = parse({ slug: "a".repeat(81) });
    expect(!long.ok && long.fieldErrors.slug).toBe(technicianMessages.slugTooLong);
  });

  it("limits name length (100) and description length (1000)", () => {
    expect(parse({ name: "x".repeat(100) }).ok).toBe(true);
    const name = parse({ name: "x".repeat(101) });
    expect(!name.ok && name.fieldErrors.name).toBe(technicianMessages.nameTooLong);
    expect(parse({ description: "x".repeat(1000) }).ok).toBe(true);
    const description = parse({ description: "x".repeat(1001) });
    expect(!description.ok && description.fieldErrors.description).toBe(technicianMessages.descriptionTooLong);
  });

  it.each(["-1", "10000", "1.5", "abc", "1e3", "12345"])("rejects sort order %j", (sortOrder) => {
    const result = parse({ sortOrder });
    expect(!result.ok && result.fieldErrors.sortOrder).toBe(technicianMessages.sortOrderInvalid);
  });

  it("accepts the sort order bounds 0 and 9999", () => {
    expect(parse({ sortOrder: "0" }).ok).toBe(true);
    expect(parse({ sortOrder: "9999" }).ok).toBe(true);
  });

  it("accepts only the known publication and activity values", () => {
    expect(parse({ status: "published", active: "inactive" }).ok).toBe(true);
    for (const status of ["", "PUBLISHED", "archived", "true"]) {
      const result = parse({ status });
      expect(!result.ok && result.fieldErrors.status).toBe(technicianMessages.statusInvalid);
    }
    for (const active of ["", "yes", "ACTIVE"]) {
      const result = parse({ active });
      expect(!result.ok && result.fieldErrors.active).toBe(technicianMessages.activeInvalid);
    }
  });

  it("treats a missing field as empty, so a forged request without fields fails cleanly", () => {
    const result = parseTechnicianForm(new FormData());
    expect(result.ok).toBe(false);
  });
});

describe("parseTechnicianForm email", () => {
  it("normalises the account email and keeps it optional", () => {
    const result = parse({ email: "  Tech@Example.COM " });
    expect(result.ok && result.data.email).toBe("tech@example.com");
    const blank = parse({ email: "   " });
    expect(blank.ok && blank.data.email).toBeNull();
  });

  it("refuses a malformed email on the email field", () => {
    const result = parse({ email: "not-an-email" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.fieldErrors.email).toBe(technicianMessages.emailInvalid);
  });
});
