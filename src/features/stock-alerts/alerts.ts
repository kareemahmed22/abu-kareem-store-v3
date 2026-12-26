import { z } from "zod";

import { normalizeEgyptianMobile } from "@/features/technicians/contact";

export type StockAlert = {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  email: string;
  phone: string | null;
  createdAt: string;
  notifiedAt: string | null;
};

export type StockAlertGroup = {
  productId: string;
  productName: string;
  productSlug: string;
  pending: StockAlert[];
  notified: StockAlert[];
};

export type StockAlertState = {
  status: "idle" | "success" | "duplicate" | "error";
  message?: string;
};

export const initialStockAlertState: StockAlertState = { status: "idle" };

const uuidSchema = z.uuid();
const emailSchema = z.email().max(254);

/**
 * Validates a visitor's request. Email is required (the automatic notification
 * goes there); the phone is optional and only stored when it is a real
 * Egyptian mobile.
 */
export function parseStockAlertInput(input: {
  productId: unknown;
  email: unknown;
  phone: unknown;
}):
  | { ok: true; productId: string; email: string; phone: string | null }
  | { ok: false; message: string } {
  const productId = uuidSchema.safeParse(input.productId);
  if (!productId.success) return { ok: false, message: "المنتج ده مش متاح لطلب التنبيه." };

  const rawEmail = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const email = emailSchema.safeParse(rawEmail);
  if (!email.success) return { ok: false, message: "اكتب إيميل صح عشان نبعّتلك عليه التنبيه." };

  const rawPhone = typeof input.phone === "string" ? input.phone.trim() : "";
  const phone = rawPhone ? normalizeEgyptianMobile(rawPhone) : null;
  if (rawPhone && !phone) {
    return { ok: false, message: "رقم الموبايل مش مظبوط، اكتبه صح أو سيبه فاضي." };
  }
  return { ok: true, productId: productId.data, email: email.data, phone };
}

const alertRowSchema = z.object({
  id: z.uuid(),
  product_id: z.uuid(),
  email: z.string(),
  phone: z.string().nullable(),
  created_at: z.string(),
  notified_at: z.string().nullable(),
  products: z.object({ name: z.string(), slug: z.string() }).nullable(),
});

/** Pure row mapping, kept separate so it is unit-testable without a database. */
export function parseStockAlerts(data: unknown): StockAlert[] {
  const rows = z.array(alertRowSchema).safeParse(data ?? []);
  if (!rows.success) return [];
  return rows.data.map((row) => ({
    id: row.id,
    productId: row.product_id,
    productName: row.products?.name ?? "منتج اتشال",
    productSlug: row.products?.slug ?? "",
    email: row.email,
    phone: row.phone,
    createdAt: row.created_at,
    notifiedAt: row.notified_at,
  }));
}

/** Groups alerts by product, in first-seen (newest activity) order. */
export function groupStockAlerts(alerts: readonly StockAlert[]): StockAlertGroup[] {
  const groups = new Map<string, StockAlertGroup>();
  for (const alert of alerts) {
    let group = groups.get(alert.productId);
    if (!group) {
      group = {
        productId: alert.productId,
        productName: alert.productName,
        productSlug: alert.productSlug,
        pending: [],
        notified: [],
      };
      groups.set(alert.productId, group);
    }
    (alert.notifiedAt ? group.notified : group.pending).push(alert);
  }
  return [...groups.values()];
}

/** wa.me link to the customer, for the optional phone follow-up. */
export function stockAlertWhatsappHref(alert: {
  phone: string;
  productName: string;
}): string {
  const message = `أهلًا بيك، معاك محل أبو كريم. المنتج اللي طلبت ننبّهك عنه «${alert.productName}» رجع وبقى متوفر. تحب نجهّزهولك؟`;
  return `https://wa.me/20${alert.phone.slice(1)}?text=${encodeURIComponent(message)}`;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** The automatic "it is back" email: subject, plain text, and a simple RTL HTML body. */
export function buildStockAlertEmail(input: {
  productName: string;
  productUrl: string;
  shopPhone: string;
}): { subject: string; text: string; html: string } {
  const subject = `«${input.productName}» رجع وبقى متوفر — محل أبو كريم`;
  const text = [
    "أهلًا بيك،",
    "",
    `المنتج اللي طلبت ننبّهك عنه «${input.productName}» رجع وبقى متوفر في محل أبو كريم.`,
    `شوفه واطلبه من هنا: ${input.productUrl}`,
    `أو كلّمنا واتساب على ${input.shopPhone}.`,
    "",
    "محل أبو كريم — قهبونة، مركز الحسينية، محافظة الشرقية",
  ].join("\n");
  const html = `<!doctype html>
<html lang="ar" dir="rtl"><body style="font-family:Tahoma,Arial,sans-serif;line-height:1.8;color:#0f172a">
<p>أهلًا بيك،</p>
<p>المنتج اللي طلبت ننبّهك عنه <strong>«${escapeHtml(input.productName)}»</strong> رجع وبقى متوفر في محل أبو كريم.</p>
<p><a href="${escapeHtml(input.productUrl)}" style="display:inline-block;background:#0369a1;color:#fff;padding:10px 22px;border-radius:999px;text-decoration:none;font-weight:bold">شوف المنتج واطلبه</a></p>
<p>أو كلّمنا واتساب على <span dir="ltr">${escapeHtml(input.shopPhone)}</span>.</p>
<p style="color:#64748b;font-size:13px">محل أبو كريم — قهبونة، مركز الحسينية، محافظة الشرقية</p>
</body></html>`;
  return { subject, text, html };
}
