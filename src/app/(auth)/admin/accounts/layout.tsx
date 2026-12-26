import { requirePermission } from "@/features/auth/session";

/** Same reasoning as the products layout: a real 307 before `loading.tsx` starts streaming. */
export default async function AdminAccountsLayout({ children }: LayoutProps<"/admin/accounts">) {
  await requirePermission("accounts:manage", "/admin");
  return children;
}
