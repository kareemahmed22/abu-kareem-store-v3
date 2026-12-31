import { z } from "zod";

import { hasPermission, type Permission, type UserRole, userRoles } from "./roles";

/**
 * Paths that require a session. `src/proxy.ts` must match each of them.
 * `/technician` is the linked technician's own page; the public directory
 * stays `/technicians` (plural) and is not protected.
 */
export const protectedPaths = ["/account", "/admin", "/technician"] as const;

export type ProtectedPath = (typeof protectedPaths)[number];

export type CurrentUser = {
  id: string;
  email: string | null;
  fullName: string | null;
  role: UserRole;
  isActive: boolean;
};

export type SessionState =
  /** Supabase environment variables are missing. */
  | { status: "unconfigured" }
  | { status: "anonymous" }
  /** The profile could not be read, so nothing is allowed. */
  | { status: "unavailable" }
  | { status: "no-profile" }
  | { status: "inactive" }
  | { status: "active"; user: CurrentUser };

const profileSchema = z.object({
  full_name: z.string().nullable(),
  role: z.enum(userRoles),
  is_active: z.boolean(),
});

/** `identity` must come from a verified token, `profile` from the database. */
export function toSessionState(
  identity: { id: string; email: string | null },
  profile: { data: unknown; error: unknown },
): SessionState {
  if (profile.error) return { status: "unavailable" };
  if (!profile.data) return { status: "no-profile" };

  const row = profileSchema.safeParse(profile.data);
  if (!row.success) return { status: "unavailable" };
  if (!row.data.is_active) return { status: "inactive" };

  return {
    status: "active",
    user: { ...identity, fullName: row.data.full_name, role: row.data.role, isActive: true },
  };
}

/** Reads the identity from verified JWT claims; anything unexpected is rejected. */
export function identityFromClaims(claims: unknown) {
  const result = z
    .object({
      sub: z.uuid(),
      role: z.literal("authenticated"),
      email: z.string().optional(),
      is_anonymous: z.boolean().optional(),
    })
    .safeParse(claims);

  if (!result.success || result.data.is_anonymous) return null;
  return { id: result.data.sub, email: result.data.email || null };
}

export type AccessDecision =
  | { allowed: true; user: CurrentUser }
  | { allowed: false; redirectTo: string };

export function decideAccess(
  state: SessionState,
  permission: Permission,
  path: ProtectedPath,
): AccessDecision {
  const deny = (redirectTo: string) => ({ allowed: false, redirectTo }) as const;

  switch (state.status) {
    case "active":
      // Every role may view `/account`, so this cannot loop.
      return hasPermission(state.user, permission)
        ? { allowed: true, user: state.user }
        : deny("/account?error=forbidden");
    case "anonymous":
      return deny(`/login?next=${encodeURIComponent(path)}`);
    case "unconfigured":
      return deny("/login");
    default:
      return deny(`/login?reason=${state.status}`);
  }
}

/**
 * May this session manage technicians inline on the public directory?
 * The same `technicians:manage` permission the admin pages and actions
 * demand (owner and manager); visitors, technicians and customers never
 * see management controls. Hiding them is presentation only: every
 * action re-checks the permission on the server.
 */
export function canManageTechnicians(state: SessionState): boolean {
  return state.status === "active" && hasPermission(state.user, "technicians:manage");
}

export function homePathFor(role: UserRole): ProtectedPath {
  const user = { role, isActive: true };
  if (hasPermission(user, "admin:access")) return "/admin";
  if (hasPermission(user, "technician:self")) return "/technician";
  return "/account";
}

/** The permission each protected path itself demands. */
const pathPermissions: Record<ProtectedPath, Permission> = {
  "/account": "account:view",
  "/admin": "admin:access",
  "/technician": "technician:self",
};

/** `next` is user input: only known internal paths the role may open are used. */
export function destinationAfterLogin(role: UserRole, next: unknown): ProtectedPath {
  const requested = protectedPaths.find((path) => path === next);
  if (!requested || !hasPermission({ role, isActive: true }, pathPermissions[requested])) {
    return homePathFor(role);
  }
  return requested;
}

export function isProtectedPath(pathname: string) {
  return protectedPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}
