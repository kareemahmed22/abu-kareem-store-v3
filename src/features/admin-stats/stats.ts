import { z } from "zod";

import { userRoles } from "@/features/auth/roles";

export type OwnerStats = {
  registeredCount: number;
  registeredLast7Days: number;
  uniqueVisitors: number;
  visitsToday: number;
  uniqueVisitorsToday: number;
  visitsLast7Days: number;
  uniqueVisitorsLast7Days: number;
};

export type RecentRegistration = {
  email: string | null;
  fullName: string | null;
  role: (typeof userRoles)[number];
  isActive: boolean;
  createdAt: string;
};

const count = z.coerce.number().int().nonnegative();

const statsRowSchema = z.object({
  registered_count: count,
  registered_last_7_days: count,
  unique_visitors: count,
  visits_today: count,
  unique_visitors_today: count,
  visits_last_7_days: count,
  unique_visitors_last_7_days: count,
});

const registrationRowSchema = z.object({
  email: z.string().nullable(),
  full_name: z.string().nullable(),
  role: z.enum(userRoles),
  is_active: z.boolean(),
  created_at: z.string(),
});

/** Pure row mapping, kept separate so it is unit-testable without a database. */
export function parseOwnerStats(data: unknown): OwnerStats | null {
  const rows = z.array(statsRowSchema).safeParse(data ?? []);
  const row = rows.success ? rows.data[0] : undefined;
  if (!row) return null;
  return {
    registeredCount: row.registered_count,
    registeredLast7Days: row.registered_last_7_days,
    uniqueVisitors: row.unique_visitors,
    visitsToday: row.visits_today,
    uniqueVisitorsToday: row.unique_visitors_today,
    visitsLast7Days: row.visits_last_7_days,
    uniqueVisitorsLast7Days: row.unique_visitors_last_7_days,
  };
}

export function parseRecentRegistrations(data: unknown): RecentRegistration[] {
  const rows = z.array(registrationRowSchema).safeParse(data ?? []);
  if (!rows.success) return [];
  return rows.data.map((row) => ({
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    isActive: row.is_active,
    createdAt: row.created_at,
  }));
}

