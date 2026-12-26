import { requirePermission } from "@/features/auth/session";

/**
 * Checked here as well as in each page. `loading.tsx` lets a page start streaming
 * before its own check runs, which would answer 200 and redirect inside the stream;
 * a layout sits outside that boundary, so a visitor or non-admin gets a real 307
 * before any admin markup is sent. Each page still checks for itself, because a
 * layout does not re-run on client-side navigation.
 */
export default async function AdminProductsLayout({ children }: LayoutProps<"/admin/products">) {
  await requirePermission("catalog:manage", "/admin");
  return children;
}
