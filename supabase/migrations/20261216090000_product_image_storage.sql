-- Phase 04C: storage for product images.
--
-- Adds the private `product-images` bucket, the Storage policies that go with it,
-- and two integrity helpers on public.product_images. No data changes, no sample
-- files and no new tables.
--
-- Who may do what (same rule as the catalog tables, see 20261214120000):
--   * Visitors and signed-in users read an object only while a product_images row
--     points to it and that row is visible to them, i.e. its product is published
--     and its category is active. A draft's pictures are never readable, even for
--     someone who guesses the path. The bucket is private, so there are no public
--     URLs: the site hands out short-lived signed URLs, which Storage only issues
--     for objects the caller may read.
--   * Only an active admin (private.is_active_admin(), role read from
--     public.profiles, never from the token) uploads, replaces, lists or deletes.
--   * An object path must be `<product id>/<uuid>.<jpg|png|webp>` for a product
--     that exists, so a file always lives in its own product's folder.
-- The bucket also refuses anything but JPEG, PNG and WebP and files over 5 MiB at
-- the Storage API, independently of the application.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- public.product_images
-- ---------------------------------------------------------------------------
-- A path that starts with a UUID folder must be the folder of this very product,
-- so a row can never claim another product's file. Older free-form paths (04A)
-- are not touched.
alter table public.product_images
  add constraint product_images_folder_check check (
    storage_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
    or split_part(storage_path, '/', 1) = product_id::text
  );

-- The Storage read policy looks a row up by path.
create index product_images_storage_path_idx on public.product_images (storage_path);

-- ---------------------------------------------------------------------------
-- storage.objects policies (RLS is already enabled by Supabase)
-- ---------------------------------------------------------------------------
-- Columns are always written as `objects.name`: inside the subqueries a bare
-- `name` would silently mean `products.name`.
create policy product_images_objects_select_public on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'product-images'
    and exists (
      select 1 from public.product_images
      where product_images.storage_path = objects.name
    )
  );

create policy product_images_objects_admin_select on storage.objects
  for select to authenticated
  using (bucket_id = 'product-images' and (select private.is_active_admin()));

create policy product_images_objects_admin_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and (select private.is_active_admin())
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    and exists (select 1 from public.products where products.id::text = split_part(objects.name, '/', 1))
  );

create policy product_images_objects_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images' and (select private.is_active_admin()))
  with check (
    bucket_id = 'product-images'
    and (select private.is_active_admin())
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    and exists (select 1 from public.products where products.id::text = split_part(objects.name, '/', 1))
  );

create policy product_images_objects_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and (select private.is_active_admin()));
