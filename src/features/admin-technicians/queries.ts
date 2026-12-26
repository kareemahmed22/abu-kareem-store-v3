import "server-only";

import { signImagePaths } from "@/features/products/image-urls";
import { TECHNICIAN_PHOTOS_BUCKET } from "@/features/technicians/photo-rules";
import type { createClient } from "@/lib/supabase/server";

import type { AdminTechnician } from "./types";

type Db = Awaited<ReturnType<typeof createClient>>;

const columns =
  "id, slug, name, phone, whatsapp, description, specialties, service_areas, is_active, is_published, sort_order, photo_path, updated_at";

type Row = {
  id: string;
  slug: string;
  name: string;
  phone: string;
  whatsapp: string | null;
  description: string | null;
  specialties: string[];
  service_areas: string[];
  is_active: boolean;
  is_published: boolean;
  sort_order: number;
  photo_path: string | null;
  updated_at: string;
};

const toAdmin = (row: Row): AdminTechnician => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  phone: row.phone,
  whatsapp: row.whatsapp,
  description: row.description,
  specialties: row.specialties,
  serviceAreas: row.service_areas,
  isActive: row.is_active,
  isPublished: row.is_published,
  sortOrder: row.sort_order,
  photoPath: row.photo_path,
  photoUrl: null,
  updatedAt: row.updated_at,
});

/** Every technician, drafts and deactivated ones included. RLS lets only an active admin read them all. */
export async function listAdminTechnicians(db: Db): Promise<AdminTechnician[]> {
  const { data, error } = await db
    .from("technicians")
    .select(columns)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (error) {
    console.error("[admin-technicians] list", { code: error.code, message: error.message });
    throw new Error("Could not load technicians");
  }
  return (data ?? []).map(toAdmin);
}

export async function getAdminTechnician(db: Db, id: string): Promise<AdminTechnician | null> {
  const { data, error } = await db.from("technicians").select(columns).eq("id", id).maybeSingle();
  if (error) {
    console.error("[admin-technicians] get", { code: error.code, message: error.message });
    throw new Error("Could not load the technician");
  }
  if (!data) return null;
  const technician = toAdmin(data);
  if (technician.photoPath) {
    const urls = await signImagePaths(db, [technician.photoPath], TECHNICIAN_PHOTOS_BUCKET);
    technician.photoUrl = urls.get(technician.photoPath) ?? null;
  }
  return technician;
}
