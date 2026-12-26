import { describe, expect, it } from "vitest";

import { businessDetails } from "@/config/business";
import { formatShopPhone, shopPhoneHref, shopWhatsappHref } from "@/lib/whatsapp";

describe("shop WhatsApp links", () => {
  it("builds a wa.me link to the shop with the message encoded", () => {
    const href = shopWhatsappHref("عاوز أطلب: رسيفر — الكمية: ٢");
    expect(href).toContain(`https://wa.me/${businessDetails.whatsapp}?text=`);
    expect(decodeURIComponent(href?.split("text=")[1] ?? "")).toBe("عاوز أطلب: رسيفر — الكمية: ٢");
  });

  it("builds a tel link and a grouped display number", () => {
    expect(shopPhoneHref()).toBe(`tel:${businessDetails.phone}`);
    expect(formatShopPhone()).toMatch(/^01\d{2} \d{3} \d{4}$/);
  });
});
