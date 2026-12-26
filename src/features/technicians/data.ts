import "server-only";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

import { type Technician, technicianColumns, toTechnician } from "./types";

/**
 * Published, active technicians only. The `is_published` and `is_active` filters are
 * written out even though RLS already enforces them, so the intent is visible here
 * and an admin browsing the site still sees only what visitors see.
 *
 * A failed query throws (the public error boundary shows it): it must never look like
 * "there are no technicians".
 */
export async function getTechnicians(): Promise<Technician[]> {
  if (!isSupabaseConfigured()) return [];
  const { data, error } = await (await createClient())
    .from("technicians")
    .select(technicianColumns)
    .eq("is_published", true)
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (error) {
    console.error("[technicians] list", { code: error.code, message: error.message });
    throw new Error("Could not load technicians");
  }
  return (data ?? []).map(toTechnician);
}

export async function getTechnicianBySlug(slug: string): Promise<Technician | null> {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await (await createClient())
    .from("technicians")
    .select(technicianColumns)
    .eq("slug", slug)
    .eq("is_published", true)
    .eq("is_active", true)
    .maybeSingle();
  if (error) {
    console.error("[technicians] by slug", { code: error.code, message: error.message });
    throw new Error("Could not load the technician");
  }
  return data ? toTechnician(data) : null;
}
