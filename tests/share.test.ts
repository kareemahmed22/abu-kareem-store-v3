import { describe, expect, it } from "vitest";

import { buildShareText, shareTitle, whatsappShareHref } from "@/lib/share";

const url = "https://kareemahmed22.github.io/abu-kareem-store-preview/";

describe("share text", () => {
  it("includes shop, services, address, phone and link", () => {
    const text = buildShareText(url);
    expect(text).toContain("محل أبو كريم");
    expect(text).toContain("بيع وتركيب وصيانة");
    expect(text).toContain("قهبونة، مركز الحسينية، محافظة الشرقية");
    expect(text).toContain("01148054555");
    expect(text).toContain(url);
  });

  it("builds a WhatsApp share link with the encoded text", () => {
    const href = whatsappShareHref(url);
    expect(href.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(href.split("?text=")[1] ?? "")).toBe(buildShareText(url));
  });

  it("has an Arabic share title", () => {
    expect(shareTitle).toContain("أبو كريم");
  });
});
