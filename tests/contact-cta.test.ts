import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PortalHero, TrustContact } from "@/features/home/home-experience";

describe("home experience", () => {
  it("portal hero searches the catalog and offers compact actions", () => {
    const html = renderToStaticMarkup(createElement(PortalHero));

    expect(html).toContain('action="products/"');
    expect(html).toContain('name="q"');
    expect(html).toContain("واتساب");
    expect(html).toContain("data:image/webp;base64,");
  });

  it("trust contact shows the shop phone and WhatsApp", () => {
    const html = renderToStaticMarkup(createElement(TrustContact));

    expect(html).toContain("01148054555");
    expect(html).toContain("كلمنا واتساب");
    expect(html).toContain("قهبونة، مركز الحسينية، محافظة الشرقية");
  });
});
