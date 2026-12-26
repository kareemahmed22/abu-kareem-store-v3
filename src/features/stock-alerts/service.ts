import "server-only";

import { z } from "zod";

import { siteConfig } from "@/config/site";
import { formatShopPhone } from "@/lib/whatsapp";
import type { createClient } from "@/lib/supabase/server";

import {
  buildStockAlertEmail,
  parseStockAlertInput,
  parseStockAlerts,
  type StockAlert,
  type StockAlertState,
} from "./alerts";
import { sendStockAlertEmail, stockAlertEmailConfigured } from "./email";

type Db = Awaited<ReturnType<typeof createClient>>;

/**
 * A visitor's back-in-stock request. RLS only accepts it for a published
 * product; the partial unique index turns a repeated pending request into a
 * friendly "already registered" instead of a second row.
 */
export async function createStockAlertRecord(
  db: Db,
  input: { productId: unknown; email: unknown; phone: unknown },
): Promise<StockAlertState> {
  const parsed = parseStockAlertInput(input);
  if (!parsed.ok) return { status: "error", message: parsed.message };

  const { error } = await db.from("stock_alerts").insert({
    product_id: parsed.productId,
    email: parsed.email,
    phone: parsed.phone,
  });
  if (!error) {
    return {
      status: "success",
      message: "تمام، سجّلنا إيميلك. أول ما المنتج يرجع هيوصلك إيميل على طول.",
    };
  }
  if (error.code === "23505") {
    return {
      status: "duplicate",
      message: "إيميلك متسجّل عندنا للمنتج ده أصلًا، هنبّعتلك أول ما يرجع.",
    };
  }
  console.error("[stock-alerts] insert", { code: error.code, message: error.message });
  return {
    status: "error",
    message: "حصلت مشكلة وإحنا بنسجّل طلبك. جرّب تاني أو كلّمنا واتساب.",
  };
}

/** Admin list, newest first. Returns null when the table is not there yet. */
export async function listStockAlerts(db: Db): Promise<StockAlert[] | null> {
  const { data, error } = await db
    .from("stock_alerts")
    .select("id, product_id, email, phone, created_at, notified_at, products(name, slug)")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) {
    console.error("[stock-alerts] list", { code: error.code, message: error.message });
    return null;
  }
  return parseStockAlerts(data);
}

/** Pending count for the admin home; 0 when unavailable so the page still opens. */
export async function countPendingStockAlerts(db: Db): Promise<number> {
  const { count, error } = await db
    .from("stock_alerts")
    .select("id", { count: "exact", head: true })
    .is("notified_at", null);
  if (error) return 0;
  return count ?? 0;
}

const idSchema = z.uuid();

export async function markStockAlertNotifiedRecord(db: Db, id: unknown): Promise<boolean> {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return false;
  const { error } = await db
    .from("stock_alerts")
    .update({ notified_at: new Date().toISOString() })
    .eq("id", parsed.data)
    .is("notified_at", null);
  if (error) console.error("[stock-alerts] notify", { code: error.code, message: error.message });
  return !error;
}

export async function deleteStockAlertRecord(db: Db, id: unknown): Promise<boolean> {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return false;
  const { error } = await db.from("stock_alerts").delete().eq("id", parsed.data);
  if (error) console.error("[stock-alerts] delete", { code: error.code, message: error.message });
  return !error;
}

export type NotifyResult = { sent: number; pending: number; configured: boolean };

/**
 * Emails everyone waiting on a product and marks each successful send
 * notified. Best-effort by design: no email key, a provider failure, or a
 * missing table leaves alerts pending for the admin instead of breaking the
 * product save that triggered this.
 */
export async function notifyStockAlerts(
  db: Db,
  product: { id: string; name: string; slug: string },
  send: typeof sendStockAlertEmail = sendStockAlertEmail,
): Promise<NotifyResult> {
  const configured = stockAlertEmailConfigured();
  const { data, error } = await db
    .from("stock_alerts")
    .select("id, email")
    .eq("product_id", product.id)
    .is("notified_at", null)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) {
    console.error("[stock-alerts] pending lookup", { code: error.code, message: error.message });
    return { sent: 0, pending: 0, configured };
  }
  const waiting = data ?? [];
  if (!configured || waiting.length === 0) {
    return { sent: 0, pending: waiting.length, configured };
  }

  const email = buildStockAlertEmail({
    productName: product.name,
    productUrl: `${siteConfig.url}/products/${product.slug}`,
    shopPhone: formatShopPhone() ?? "",
  });

  let sent = 0;
  for (const alert of waiting) {
    const ok = await send({ to: alert.email, ...email });
    if (!ok) continue;
    const { error: markError } = await db
      .from("stock_alerts")
      .update({ notified_at: new Date().toISOString() })
      .eq("id", alert.id)
      .is("notified_at", null);
    if (!markError) sent += 1;
  }
  return { sent, pending: waiting.length - sent, configured };
}
