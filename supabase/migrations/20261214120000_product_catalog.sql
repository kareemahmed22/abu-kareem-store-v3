-- Phase 04A: product catalog foundation (categories, products, product_images).
--
-- Schema, constraints, Row Level Security and privileges only. No storage
-- bucket, no uploads, no inventory quantities and no sample products.
--
-- Who may do what:
--   * Everyone (anon and signed in) reads active categories, published products
--     of an active category, and the images of those products.
--   * Only an active admin (private.is_active_admin(), which reads the role from
--     public.profiles, never from the token) reads drafts and writes the catalog.
--
-- Every table follows the profiles pattern: start from no privileges, grant
-- exactly what is needed, then let RLS decide which rows.

create type public.product_availability as enum ('in_stock', 'out_of_stock', 'on_request');

-- ---------------------------------------------------------------------------
-- categories
-- ---------------------------------------------------------------------------
-- Fixed in this phase: the five rows below are the only ones, and there is no UI
-- to manage them. `slug` equals the category id the storefront already uses
-- (src/features/products/types.ts), so Phase 04B can map rows to `Product`.
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null,
  description text,
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_slug_key unique (slug),
  constraint categories_name_check check (
    name = btrim(name) and char_length(name) between 1 and 100
  ),
  constraint categories_slug_check check (
    slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60
  ),
  constraint categories_description_check check (
    description is null
    or (description = btrim(description) and char_length(description) between 1 and 500)
  ),
  constraint categories_display_order_check check (display_order >= 0)
);

comment on table public.categories is
  'Product categories. Fixed in Phase 04A; changed only by migrations or an active admin.';

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function private.set_updated_at();

insert into public.categories (name, slug, description, display_order) values
  ('الرسيفرات', 'receivers', 'أجهزة استقبال القنوات الفضائية', 1),
  ('الريموتات', 'remotes', 'ريموتات الأجهزة والشاشات', 2),
  ('الشاشات', 'screens', 'شاشات وتلفزيونات', 3),
  ('الأطباق والعدسات', 'dishes', 'أطباق الاستقبال ووحدات LNB', 4),
  ('الإكسسوارات', 'accessories', 'كابلات ومستلزمات التركيب', 5)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- products
-- ---------------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  -- A category that still has products cannot be deleted.
  category_id uuid not null references public.categories (id) on delete restrict,
  name text not null,
  slug text not null,
  description text,
  -- Integer piasters (1 EGP = 100), never floating point. NULL means no price is
  -- published, which the storefront already supports.
  price integer,
  availability_status public.product_availability not null default 'on_request',
  -- New products start as drafts.
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_slug_key unique (slug),
  constraint products_name_check check (
    name = btrim(name) and char_length(name) between 1 and 200
  ),
  constraint products_slug_check check (
    slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120
  ),
  constraint products_description_check check (
    description is null
    or (description = btrim(description) and char_length(description) between 1 and 5000)
  ),
  constraint products_price_check check (price is null or price >= 0)
);

comment on table public.products is 'Catalog products. Drafts are visible to active admins only.';
comment on column public.products.price is 'Integer piasters (1 EGP = 100). NULL = no published price.';

create index products_category_id_idx on public.products (category_id);
create index products_published_created_idx on public.products (created_at desc) where is_published;

create trigger products_set_updated_at
  before update on public.products
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- product_images
-- ---------------------------------------------------------------------------
-- Only a path is stored. The Storage bucket and its policies come in Phase 04C.
create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  storage_path text not null,
  alt_text text not null,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint product_images_product_path_key unique (product_id, storage_path),
  -- A relative object path: no leading slash, no `..` segments, no backslashes.
  constraint product_images_path_check check (
    storage_path = btrim(storage_path)
    and char_length(storage_path) between 1 and 500
    and storage_path !~ '(^/|\.\.|\\)'
  ),
  constraint product_images_alt_check check (
    alt_text = btrim(alt_text) and char_length(alt_text) between 1 and 300
  ),
  constraint product_images_display_order_check check (display_order >= 0)
);

comment on table public.product_images is 'Image paths of a product. No files are stored here.';

create index product_images_product_order_idx
  on public.product_images (product_id, display_order);

-- ---------------------------------------------------------------------------
-- Privileges: start from nothing, then grant exactly what is needed.
-- ---------------------------------------------------------------------------
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;

revoke all on table public.categories, public.products, public.product_images
  from public, anon, authenticated;

grant select on table public.categories, public.products, public.product_images
  to anon, authenticated;

-- Writes are for the signed-in role only, and RLS then limits them to active
-- admins. Column lists keep `id`, `created_at` and `updated_at` server-controlled.
grant insert (name, slug, description, display_order, is_active),
      update (name, slug, description, display_order, is_active),
      delete
  on table public.categories to authenticated;

grant insert (category_id, name, slug, description, price, availability_status, is_published),
      update (category_id, name, slug, description, price, availability_status, is_published),
      delete
  on table public.products to authenticated;

grant insert (product_id, storage_path, alt_text, display_order),
      update (storage_path, alt_text, display_order),
      delete
  on table public.product_images to authenticated;

-- Server-side administration only (this key bypasses RLS). The app never uses it.
grant select, insert, update, delete
  on table public.categories, public.products, public.product_images to service_role;

-- ---------------------------------------------------------------------------
-- Row Level Security. Policies are permissive, so a row is allowed when any
-- policy for the role allows it.
-- ---------------------------------------------------------------------------
create policy categories_select_active on public.categories
  for select to anon, authenticated
  using (is_active);

create policy categories_admin_all on public.categories
  for all to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

-- A product is public only while it is published and its category is active.
-- The subquery already runs through the categories policy, which hides inactive
-- categories from visitors; the explicit check keeps this policy correct on its own.
create policy products_select_published on public.products
  for select to anon, authenticated
  using (
    is_published
    and exists (
      select 1 from public.categories
      where categories.id = products.category_id and categories.is_active
    )
  );

create policy products_admin_all on public.products
  for all to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

-- An image is public exactly when its product is. The subquery runs with the
-- caller's rights, so it goes through the products policies above.
create policy product_images_select_public on public.product_images
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.products
      where products.id = product_images.product_id
    )
  );

create policy product_images_admin_all on public.product_images
  for all to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));
