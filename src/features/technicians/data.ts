import "server-only";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

import { signImagePaths } from "@/features/products/image-urls";

import { TECHNICIAN_PHOTOS_BUCKET } from "./photo-rules";
import {
  type ManagedTechnician,
  type Technician,
  technicianColumns,
  toTechnician,
  type TechnicianRow,
} from "./types";

type Db = Awaited<ReturnType<typeof createClient>>;

/** Signed photo URLs by storage path; a failure leaves the letter avatar. */
async function photoUrls(supabase: Db, rows: TechnicianRow[]): Promise<Map<string, string>> {
  const paths = rows.map((row) => row.photo_path).filter((path): path is string => Boolean(path));
  return signImagePaths(supabase, paths, TECHNICIAN_PHOTOS_BUCKET);
}

const photoOf = (row: TechnicianRow, urls: Map<string, string>) =>
  row.photo_path ? (urls.get(row.photo_path) ?? null) : null;

/** Attaches a signed photo URL to each row that has one; a failure leaves the avatar. */
async function withPhotos(supabase: Db, rows: TechnicianRow[]): Promise<Technician[]> {
  const urls = await photoUrls(supabase, rows);
  return rows.map((row) => toTechnician(row, photoOf(row, urls)));
}

/**
 * Published, active technicians only: what visitors see. The `is_published`
 * and `is_active` filters are written out even though RLS already enforces
 * them, so the intent is visible here.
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

/**
 * Every technician, hidden and deactivated included, for the manager's
 * inline controls on the public directory (so a hidden technician can be
 * shown again from the same page). Callers must check `technicians:manage`
 * first; RLS is the second lock, since only an active owner/manager can
 * read unpublished rows at all — anyone else would get the public rows.
 */
export async function getTechniciansForManager(): Promise<ManagedTechnician[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("technicians")
    .select(`${technicianColumns}, is_published, is_active`)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (error) {
    console.error("[technicians] manager list", { code: error.code, message: error.message });
    throw new Error("Could not load technicians");
  }
  const rows = data ?? [];
  const urls = await photoUrls(supabase, rows);
  return rows.map((row) => ({
    ...toTechnician(row, photoOf(row, urls)),
    isPublished: row.is_published,
    isActive: row.is_active,
  }));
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
