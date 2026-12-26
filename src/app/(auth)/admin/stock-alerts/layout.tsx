import { requirePermission } from "@/features/auth/session";

/** Same guard pattern as the other admin sections; the page checks again too. */
export default async function AdminStockAlertsLayout({
  children,
}: LayoutProps<"/admin/stock-alerts">) {
  await requirePermission("catalog:manage", "/admin");
  return children;
}
