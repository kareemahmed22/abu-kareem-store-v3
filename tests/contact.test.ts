import { describe, expect, it } from "vitest";

import { contactDefaults, normalizePhone, validateContact } from "@/features/contact/schema";

// Syntactically valid test input, not a real contact.
const valid = {
  name: "اختبار",
  phone: "01000000000",
  topic: "other",
  service: "",
  message: "رسالة اختبار للنموذج",
};

describe("contact form validation", () => {
  it("accepts a complete request", () => {
    expect(validateContact(valid)).toEqual({});
  });

  it("normalizes Arabic digits, spacing and the country code", () => {
    expect(normalizePhone("+20 100-000-0000")).toBe("01000000000");
    expect(normalizePhone("٠١٠٠٠٠٠٠٠٠٠")).toBe("01000000000");
  });

  it("reports every invalid field", () => {
    const errors = validateContact({ name: " ", phone: "123", topic: "", service: "", message: "" });
    expect(Object.keys(errors).sort()).toEqual(["message", "name", "phone", "topic"]);
  });

  it("requires a known service for service requests, alongside other errors", () => {
    const errors = validateContact({ ...valid, name: "", topic: "service", service: "unknown" });
    expect(Object.keys(errors).sort()).toEqual(["name", "service"]);
  });

  it("reads safe defaults from the URL", () => {
    expect(contactDefaults({ service: "receiver-update" })).toEqual({
      service: "receiver-update",
      topic: "service",
    });
    expect(contactDefaults({ service: "x", topic: "y" })).toEqual({ service: "", topic: "" });
  });
});
