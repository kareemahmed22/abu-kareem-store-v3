import { requirePermission } from "@/features/auth/session";

/** Same reasoning as the products layout: a real 307 before `loading.tsx` starts streaming. */
export default async function AdminTechniciansLayout({ children }: LayoutProps<"/admin/technicians">) {
  await requirePermission("technicians:manage", "/admin");
  return children;
}
