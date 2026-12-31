/** Must match the `app_role` enum in `supabase/migrations`. */
export const userRoles = ["owner", "admin", "staff", "technician", "customer"] as const;

export type UserRole = (typeof userRoles)[number];

export const roleLabels: Record<UserRole, string> = {
  owner: "مالك المحل",
  admin: "مدير المحل",
  staff: "موظف",
  technician: "فني",
  customer: "عميل",
};

/**
 * `account:view`, `admin:access`, `catalog:manage`, `technicians:manage`,
 * `accounts:manage`, `technician-changes:review` and `technician:self` are
 * enforced today, each also by RLS or a guarded RPC. The rest reserve names
 * for later phases.
 */
const rolePermissions = {
  // The owner can do everything an admin can, plus manage accounts and
  // approve or reject technicians' own change requests.
  owner: [
    "account:view",
    "admin:access",
    "catalog:manage",
    "technicians:manage",
    "accounts:manage",
    "technician-changes:review",
    "orders:manage",
    "tasks:assign",
  ],
  admin: ["account:view", "admin:access", "catalog:manage", "technicians:manage", "orders:manage", "tasks:assign"],
  staff: ["account:view", "orders:manage"],
  // A technician proposes changes to their own photo, bio and phone only
  // (`/technician`); nothing is published until the owner approves it, and
  // managing every technician stays with the shop.
  technician: ["account:view", "technician:self", "tasks:work"],
  customer: ["account:view"],
} as const satisfies Record<UserRole, readonly string[]>;

export type Permission = (typeof rolePermissions)[UserRole][number];

/** Inactive accounts have no permissions at all. */
export function hasPermission(
  user: { role: UserRole; isActive: boolean },
  permission: Permission,
) {
  if (!user.isActive || !Object.hasOwn(rolePermissions, user.role)) return false;
  return (rolePermissions[user.role] as readonly Permission[]).includes(permission);
}
