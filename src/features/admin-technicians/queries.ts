import "server-only";

import { z } from "zod";

import { signImagePaths } from "@/features/products/image-urls";
import { TECHNICIAN_PHOTOS_BUCKET } from "@/features/technicians/photo-rules";
import type { createClient } from "@/lib/supabase/server";

import type { AdminTechnician, TechnicianAccountLink } from "./types";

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

const noLink: TechnicianAccountLink = { status: "none", email: null };

const toAdmin = (row: Row, accountLink: TechnicianAccountLink = noLink): AdminTechnician => ({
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
  accountLink,
  updatedAt: row.updated_at,
});

const linkRowSchema = z.object({
  technician_id: z.uuid(),
  link_status: z.enum(["linked", "pending"]),
  email: z.string().nullable(),
});

/**
 * Account-link state per technician (linked account email, or the pending
 * email). The pending email has no API column grant, so this admin-only RPC
 * is the one place it is read; records with neither are simply absent.
 */
async function loadAccountLinks(db: Db): Promise<Map<string, TechnicianAccountLink>> {
  const { data, error } = await db.rpc("list_technician_account_links");
  if (error) {
    console.error("[admin-technicians] account links", { code: error.code, message: error.message });
    throw new Error("Could not load technician account links");
  }
  const rows = z.array(linkRowSchema).safeParse(data ?? []);
  if (!rows.success) throw new Error("Could not load technician account links");
  return new Map(
    rows.data.map((row) => [row.technician_id, { status: row.link_status, email: row.email }]),
  );
}

/** Every technician, drafts and deactivated ones included. RLS lets only an active admin read them all. */
export async function listAdminTechnicians(db: Db): Promise<AdminTechnician[]> {
  const [{ data, error }, links] = await Promise.all([
    db
      .from("technicians")
      .select(columns)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    loadAccountLinks(db),
  ]);
  if (error) {
    console.error("[admin-technicians] list", { code: error.code, message: error.message });
    throw new Error("Could not load technicians");
  }
  return (data ?? []).map((row) => toAdmin(row, links.get(row.id) ?? noLink));
}

export async function getAdminTechnician(db: Db, id: string): Promise<AdminTechnician | null> {
  const [{ data, error }, links] = await Promise.all([
    db.from("technicians").select(columns).eq("id", id).maybeSingle(),
    loadAccountLinks(db),
  ]);
  if (error) {
    console.error("[admin-technicians] get", { code: error.code, message: error.message });
    throw new Error("Could not load the technician");
  }
  if (!data) return null;
  const technician = toAdmin(data, links.get(data.id) ?? noLink);
  if (technician.photoPath) {
    const urls = await signImagePaths(db, [technician.photoPath], TECHNICIAN_PHOTOS_BUCKET);
    technician.photoUrl = urls.get(technician.photoPath) ?? null;
  }
  return technician;
}
