"use server";

import { revalidatePath } from "next/cache";

import { requirePermission } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

import type { StockAlertState } from "./alerts";
import {
  createStockAlertRecord,
  deleteStockAlertRecord,
  markStockAlertNotifiedRecord,
  notifyStockAlerts,
} from "./service";

// requestStockAlert is public by design: a visitor with no account leaves an
// email. It writes one row and reads nothing; RLS accepts it only for a
// published product and the unique index stops duplicates. The admin actions
// below re-check the admin session like every other admin action.
export async function requestStockAlert(
  _previous: StockAlertState,
  formData: FormData,
): Promise<StockAlertState> {
  const db = await createClient();
  return createStockAlertRecord(db, {
    productId: formData.get("productId"),
    email: formData.get("email"),
    phone: formData.get("phone"),
  });
}

export async function markStockAlertNotified(formData: FormData): Promise<void> {
  await requirePermission("catalog:manage", "/admin");
  const db = await createClient();
  await markStockAlertNotifiedRecord(db, formData.get("id"));
  revalidatePath("/admin/stock-alerts");
  revalidatePath("/admin");
}

export async function deleteStockAlert(formData: FormData): Promise<void> {
  await requirePermission("catalog:manage", "/admin");
  const db = await createClient();
  await deleteStockAlertRecord(db, formData.get("id"));
  revalidatePath("/admin/stock-alerts");
  revalidatePath("/admin");
}

/** Manual retry: email everyone still waiting on one product. */
export async function sendStockAlertEmails(formData: FormData): Promise<void> {
  await requirePermission("catalog:manage", "/admin");
  const db = await createClient();
  const productId = formData.get("productId");
  if (typeof productId === "string") {
    const { data: product } = await db
      .from("products")
      .select("id, name, slug")
      .eq("id", productId)
      .maybeSingle();
    if (product) await notifyStockAlerts(db, product);
  }
  revalidatePath("/admin/stock-alerts");
  revalidatePath("/admin");
}
