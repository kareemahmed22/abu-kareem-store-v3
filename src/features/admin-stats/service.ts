import "server-only";

import type { createClient } from "@/lib/supabase/server";

import {
  type OwnerStats,
  parseOwnerStats,
  parseRecentRegistrations,
  type RecentRegistration,
} from "./stats";

export type { OwnerStats, RecentRegistration } from "./stats";

type Db = Awaited<ReturnType<typeof createClient>>;

/**
 * Owner dashboard numbers. Both RPCs refuse non-owners in the database; a
 * failure here (for example the stats migration is not applied yet) returns
 * null so the admin page still opens with a notice instead of crashing.
 */
export async function loadOwnerDashboard(
  db: Db,
): Promise<{ stats: OwnerStats; recent: RecentRegistration[] } | null> {
  const [statsResult, recentResult] = await Promise.all([
    db.rpc("owner_stats"),
    db.rpc("recent_registrations", { max_rows: 10 }),
  ]);
  if (statsResult.error) {
    console.error("[admin-stats] owner_stats", {
      code: statsResult.error.code,
      message: statsResult.error.message,
    });
    return null;
  }
  const stats = parseOwnerStats(statsResult.data);
  if (!stats) return null;
  return {
    stats,
    recent: recentResult.error ? [] : parseRecentRegistrations(recentResult.data),
  };
}
