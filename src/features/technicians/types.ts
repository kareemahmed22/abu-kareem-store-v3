/** A technician as the directory shows them. Mirrors `public.technicians`. */
export type Technician = {
  id: string;
  slug: string;
  name: string;
  phone: string;
  whatsapp: string | null;
  description: string | null;
  specialties: readonly string[];
  serviceAreas: readonly string[];
  /** Short-lived signed URL of the photo, or null: the letter avatar shows. */
  photoUrl: string | null;
};

/**
 * A technician as the shop's manager sees them on the public directory:
 * the public shape plus the two flags that decide whether visitors see
 * them at all. Only ever built for a `technicians:manage` session.
 */
export type ManagedTechnician = Technician & {
  isPublished: boolean;
  isActive: boolean;
};

/** The columns the directory reads. Never `select("*")`: new columns stay private by default. */
export const technicianColumns =
  "id, slug, name, phone, whatsapp, description, specialties, service_areas, photo_path";

export type TechnicianRow = {
  id: string;
  slug: string;
  name: string;
  phone: string;
  whatsapp: string | null;
  description: string | null;
  specialties: string[];
  service_areas: string[];
  photo_path: string | null;
};

export function toTechnician(row: TechnicianRow, photoUrl: string | null = null): Technician {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    phone: row.phone,
    whatsapp: row.whatsapp,
    description: row.description,
    specialties: row.specialties,
    serviceAreas: row.service_areas,
    photoUrl,
  };
}
