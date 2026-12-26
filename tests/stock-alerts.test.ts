import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  buildStockAlertEmail,
  groupStockAlerts,
  parseStockAlertInput,
  parseStockAlerts,
  stockAlertWhatsappHref,
} from "@/features/stock-alerts/alerts";
import { sendStockAlertEmail, stockAlertEmailConfigured } from "@/features/stock-alerts/email";

const productId = "00000000-0000-4000-8000-0000000000d1";

describe("parseStockAlertInput", () => {
  it("accepts an email alone and lowercases it", () => {
    expect(parseStockAlertInput({ productId, email: "  A@Test.com ", phone: "" })).toEqual({
      ok: true,
      productId,
      email: "a@test.com",
      phone: null,
    });
  });

  it("normalizes an optional Egyptian phone", () => {
    expect(
      parseStockAlertInput({ productId, email: "a@test.com", phone: "+20 101 234 5678" }),
    ).toMatchObject({ ok: true, phone: "01012345678" });
  });

  it("rejects a bad email, a bad optional phone, and a bad product id", () => {
    expect(parseStockAlertInput({ productId, email: "nope", phone: "" }).ok).toBe(false);
    expect(parseStockAlertInput({ productId, email: "a@test.com", phone: "123" }).ok).toBe(false);
    expect(parseStockAlertInput({ productId: "x", email: "a@test.com", phone: "" }).ok).toBe(false);
  });
});

describe("parseStockAlerts and groupStockAlerts", () => {
  it("maps rows and groups pending before notified per product", () => {
    const rows = parseStockAlerts([
      {
        id: "00000000-0000-4000-8000-0000000000e1",
        product_id: productId,
        email: "a@test.com",
        phone: "01012345678",
        created_at: "2026-12-26T00:00:00Z",
        notified_at: null,
        products: { name: "رسيفر", slug: "receiver" },
      },
      {
        id: "00000000-0000-4000-8000-0000000000e2",
        product_id: productId,
        email: "b@test.com",
        phone: null,
        created_at: "2026-12-25T00:00:00Z",
        notified_at: "2026-12-26T01:00:00Z",
        products: { name: "رسيفر", slug: "receiver" },
      },
    ]);
    const groups = groupStockAlerts(rows);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.pending.map((a) => a.email)).toEqual(["a@test.com"]);
    expect(groups[0]!.notified.map((a) => a.email)).toEqual(["b@test.com"]);
  });

  it("returns empty for malformed data", () => {
    expect(parseStockAlerts([{ nope: true }])).toEqual([]);
    expect(parseStockAlerts(null)).toEqual([]);
  });
});

describe("stock alert messages", () => {
  it("builds a WhatsApp link with the product name", () => {
    const href = stockAlertWhatsappHref({ phone: "01012345678", productName: "رسيفر" });
    expect(href.startsWith("https://wa.me/201012345678?text=")).toBe(true);
    expect(decodeURIComponent(href)).toContain("رجع وبقى متوفر");
  });

  it("builds an Arabic email with the product link and escaped name", () => {
    const email = buildStockAlertEmail({
      productName: "رسيفر <b>",
      productUrl: "https://abu-kareem-store.vercel.app/products/receiver",
      shopPhone: "0114 805 4555",
    });
    expect(email.subject).toContain("رجع وبقى متوفر");
    expect(email.text).toContain("https://abu-kareem-store.vercel.app/products/receiver");
    expect(email.html).toContain("&lt;b&gt;");
    expect(email.html).not.toContain("<b>");
  });
});

describe("sendStockAlertEmail", () => {
  const configuredEnv = {
    BREVO_API_KEY: "xkeysib-test",
    STOCK_ALERT_FROM_EMAIL: "alerts@b.com",
  };

  it("does nothing without a key or a sender email", async () => {
    const fetchFn = vi.fn();
    for (const env of [{}, { BREVO_API_KEY: "xkeysib-test" }, { STOCK_ALERT_FROM_EMAIL: "a@b.com" }]) {
      await expect(
        sendStockAlertEmail(
          { to: "a@test.com", subject: "s", text: "t", html: "<p>t</p>" },
          { env, fetchFn: fetchFn as never },
        ),
      ).resolves.toBe(false);
      expect(stockAlertEmailConfigured(env)).toBe(false);
    }
    expect(fetchFn).not.toHaveBeenCalled();
    expect(stockAlertEmailConfigured(configuredEnv)).toBe(true);
  });

  it("posts to Brevo with the configured sender", async () => {
    const fetchFn = vi.fn(async () => new Response("{}", { status: 201 }));
    await expect(
      sendStockAlertEmail(
        { to: "a@test.com", subject: "s", text: "t", html: "<p>t</p>" },
        {
          env: { ...configuredEnv, STOCK_ALERT_FROM_NAME: "Shop" },
          fetchFn: fetchFn as never,
        },
      ),
    ).resolves.toBe(true);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init.headers).toMatchObject({ "api-key": "xkeysib-test" });
    expect(JSON.parse(init.body as string)).toMatchObject({
      sender: { name: "Shop", email: "alerts@b.com" },
      to: [{ email: "a@test.com" }],
      subject: "s",
      textContent: "t",
      htmlContent: "<p>t</p>",
    });
  });

  it("defaults the sender name to the shop name", async () => {
    const fetchFn = vi.fn(async () => new Response("{}", { status: 201 }));
    await sendStockAlertEmail(
      { to: "a@test.com", subject: "s", text: "t", html: "<p>t</p>" },
      { env: configuredEnv, fetchFn: fetchFn as never },
    );
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string).sender).toEqual({
      name: "محل أبو كريم",
      email: "alerts@b.com",
    });
  });

  it("returns false on provider failure instead of throwing", async () => {
    const fetchFn = vi.fn(async () => new Response("no", { status: 403 }));
    await expect(
      sendStockAlertEmail(
        { to: "a@test.com", subject: "s", text: "t", html: "<p>t</p>" },
        { env: configuredEnv, fetchFn: fetchFn as never },
      ),
    ).resolves.toBe(false);
  });
});
