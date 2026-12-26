import "server-only";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

import { signImagePaths } from "@/features/products/image-urls";

import { TECHNICIAN_PHOTOS_BUCKET } from "./photo-rules";
import { type Technician, technicianColumns, toTechnician, type TechnicianRow } from "./types";

/** Attaches a signed photo URL to each row that has one; a failure leaves the avatar. */
async function withPhotos(
  supabase: Awaited<ReturnType<typeof createClient>>,
  rows: TechnicianRow[],
): Promise<Technician[]> {
  const paths = rows.map((row) => row.photo_path).filter((path): path is string => Boolean(path));
  const urls = await signImagePaths(supabase, paths, TECHNICIAN_PHOTOS_BUCKET);
  return rows.map((row) => toTechnician(row, row.photo_path ? (urls.get(row.photo_path) ?? null) : null));
}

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
  const supabase = await createClient();
  const { data, error } = await supabase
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
  return withPhotos(supabase, data ?? []);
}

export async function getTechnicianBySlug(slug: string): Promise<Technician | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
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
  return data ? (await withPhotos(supabase, [data]))[0]! : null;
}
