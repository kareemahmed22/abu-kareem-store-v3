-- Technician photo: one optional picture per technician.
--
-- A separate PRIVATE bucket (`technician-photos`), not the product bucket, so a
-- person's photo never mixes with catalog files and each bucket's policies stay
-- about one thing. Same shape as product images (20261216090000):
--   * `photo_path` is `<technician id>/<uuid>.<jpg|png|webp>` inside the
--     technician's own folder, or null (the letter avatar shows instead).
--   * Visitors read an object only while its technician is published AND active
--     and the row points at it. The bucket is private, so the site hands out
--     short-lived signed URLs, which Storage only issues for readable objects.
--     A draft technician's photo is never readable, even by guessed path.
--   * Only an active admin (private.is_active_admin(), owner included) uploads,
--     replaces, lists or deletes, and only inside an existing technician's folder.
-- The bucket also refuses anything but JPEG, PNG and WebP and files over 5 MiB
-- at the Storage API, independently of the application.

alter table public.technicians
  add column photo_path text,
  add constraint technicians_photo_path_check check (
    photo_path is null
    or photo_path ~ ('^' || id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$')
  );

comment on column public.technicians.photo_path is
  'Optional photo in the private technician-photos bucket: <technician id>/<uuid>.<ext>. Null shows the letter avatar.';

-- One file belongs to at most one technician.
create unique index technicians_photo_path_key
  on public.technicians (photo_path)
  where photo_path is not null;

-- The column grants in 20261223120000 list columns explicitly; add the new one.
-- Update only: a photo is attached after the technician exists (its folder is the id).
grant update (photo_path) on table public.technicians to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'technician-photos',
  'technician-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Columns are always written as `objects.name`: inside the subquery a bare
-- `name` would silently mean `technicians.name`.
create policy technician_photos_objects_select_public on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'technician-photos'
    and exists (
      select 1 from public.technicians
      where technicians.photo_path = objects.name
        and technicians.is_published
        and technicians.is_active
    )
  );

create policy technician_photos_objects_admin_select on storage.objects
  for select to authenticated
  using (bucket_id = 'technician-photos' and (select private.is_active_admin()));

create policy technician_photos_objects_admin_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'technician-photos'
    and (select private.is_active_admin())
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    and exists (select 1 from public.technicians where technicians.id::text = split_part(objects.name, '/', 1))
  );

create policy technician_photos_objects_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'technician-photos' and (select private.is_active_admin()))
  with check (
    bucket_id = 'technician-photos'
    and (select private.is_active_admin())
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    and exists (select 1 from public.technicians where technicians.id::text = split_part(objects.name, '/', 1))
  );

create policy technician_photos_objects_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'technician-photos' and (select private.is_active_admin()));
