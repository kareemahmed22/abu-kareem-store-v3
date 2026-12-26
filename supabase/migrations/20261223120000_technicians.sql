-- Phase 05A: technicians directory.
--
-- One table, `public.technicians`, with Row Level Security and privileges. No Storage
-- bucket (pictures are a later phase), no accounts for technicians, no bookings and
-- no sample rows.
--
-- Who may do what (same pattern as the catalog, see 20261214120000):
--   * Everyone (anon and signed in) reads a technician only while the row is both
--     published and active. A draft or a deactivated technician is never readable.
--   * Only an active admin (private.is_active_admin(), role read from public.profiles,
--     never from the token) reads every row and inserts, updates or deletes.
--
-- The phone and WhatsApp numbers of a published, active technician are public on
-- purpose: that is what the directory is for.

create table public.technicians (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null,
  -- Egyptian mobile number in its local form, 01xxxxxxxxx. The app normalises what a
  -- person types (Arabic digits, +20, spaces) before it gets here.
  phone text not null,
  whatsapp text,
  description text,
  -- Free-text tags. The application splits and trims what the admin types; the
  -- checks below keep the stored lists clean whatever writes them.
  specialties text[] not null,
  service_areas text[] not null,
  -- A technician is public only while published AND active. New rows are drafts.
  is_active boolean not null default true,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint technicians_slug_key unique (slug),
  constraint technicians_name_check check (
    name = btrim(name) and char_length(name) between 1 and 100
  ),
  constraint technicians_slug_check check (
    slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80
  ),
  constraint technicians_phone_check check (phone ~ '^01[0125][0-9]{8}$'),
  constraint technicians_whatsapp_check check (whatsapp is null or whatsapp ~ '^01[0125][0-9]{8}$'),
  constraint technicians_description_check check (
    description is null
    or (description = btrim(description) and char_length(description) between 1 and 1000)
  ),
  -- 1 to 10 items, none empty or longer than 60 characters, none with leading or trailing
  -- spaces or control characters. The items are joined with chr(31) (a control character
  -- that no item may contain) so one pattern can check every item; a CHECK cannot use a
  -- subquery, and a helper function would need privileges the writer does not have.
  constraint technicians_specialties_check check (
    cardinality(specialties) between 1 and 10
    and array_position(specialties, null) is null
    -- No item may contain the separator itself: splitting the joined text gives the items back.
    and cardinality(string_to_array(array_to_string(specialties, chr(31)), chr(31))) = cardinality(specialties)
    and array_to_string(specialties, chr(31))
      ~ '^[^\s\x01-\x1f]([^\x01-\x1f]{0,58}[^\s\x01-\x1f])?(\x1f[^\s\x01-\x1f]([^\x01-\x1f]{0,58}[^\s\x01-\x1f])?)*$'
  ),
  constraint technicians_service_areas_check check (
    cardinality(service_areas) between 1 and 10
    and array_position(service_areas, null) is null
    -- No item may contain the separator itself: splitting the joined text gives the items back.
    and cardinality(string_to_array(array_to_string(service_areas, chr(31)), chr(31))) = cardinality(service_areas)
    and array_to_string(service_areas, chr(31))
      ~ '^[^\s\x01-\x1f]([^\x01-\x1f]{0,58}[^\s\x01-\x1f])?(\x1f[^\s\x01-\x1f]([^\x01-\x1f]{0,58}[^\s\x01-\x1f])?)*$'
  ),
  constraint technicians_sort_order_check check (sort_order between 0 and 9999)
);

comment on table public.technicians is
  'Technicians directory. Visitors see published, active rows only; an active admin manages all rows.';
comment on column public.technicians.phone is 'Egyptian mobile, local form 01xxxxxxxxx. Public for published, active rows.';

create index technicians_public_order_idx
  on public.technicians (sort_order, name)
  where is_published and is_active;

create trigger technicians_set_updated_at
  before update on public.technicians
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Privileges: start from nothing, grant exactly what is needed, then let RLS
-- decide which rows.
-- ---------------------------------------------------------------------------
alter table public.technicians enable row level security;

revoke all on table public.technicians from public, anon, authenticated;

grant select on table public.technicians to anon, authenticated;

-- Writes are for the signed-in role only, and RLS then limits them to active admins.
-- Column lists keep `id`, `created_at` and `updated_at` server-controlled.
grant insert (name, slug, phone, whatsapp, description, specialties, service_areas,
              is_active, is_published, sort_order),
      update (name, slug, phone, whatsapp, description, specialties, service_areas,
              is_active, is_published, sort_order),
      delete
  on table public.technicians to authenticated;

-- Server-side administration only (this key bypasses RLS). The app never uses it.
grant select, insert, update, delete on table public.technicians to service_role;

create policy technicians_select_public on public.technicians
  for select to anon, authenticated
  using (is_published and is_active);

create policy technicians_admin_all on public.technicians
  for all to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));
