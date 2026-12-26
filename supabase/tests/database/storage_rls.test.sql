-- pgTAP tests for the `product-images` bucket and its Storage policies
-- (Phase 04C). Everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(44);

-- Fixtures ------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a1', 'admin@test.invalid', '{}'),
  ('00000000-0000-4000-8000-0000000000a2', 'off@test.invalid', '{}'),
  ('00000000-0000-4000-8000-0000000000c1', 'customer@test.invalid',
     '{"role": "admin", "is_active": true}'),
  ('00000000-0000-4000-8000-0000000000f1', 'staff@test.invalid', '{}'),
  ('00000000-0000-4000-8000-0000000000e1', 'tech@test.invalid', '{}');

update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-0000000000a1';
update public.profiles set role = 'admin', is_active = false
  where id = '00000000-0000-4000-8000-0000000000a2';
update public.profiles set role = 'staff' where id = '00000000-0000-4000-8000-0000000000f1';
update public.profiles set role = 'technician' where id = '00000000-0000-4000-8000-0000000000e1';

insert into public.categories (id, name, slug, display_order, is_active) values
  ('00000000-0000-4000-8000-0000000000b1', 'Hidden category', 'pgtap-hidden', 99, false);

insert into public.products (id, category_id, name, slug, is_published) values
  ('00000000-0000-4000-8000-0000000000d1',
     (select id from public.categories where slug = 'receivers'), 'Published', 'pgtap-published', true),
  ('00000000-0000-4000-8000-0000000000d2',
     (select id from public.categories where slug = 'receivers'), 'Draft', 'pgtap-draft', false),
  ('00000000-0000-4000-8000-0000000000d3',
     '00000000-0000-4000-8000-0000000000b1', 'In hidden category', 'pgtap-in-hidden', true);

-- Three rows with a matching object each, plus one object nobody points to.
insert into public.product_images (product_id, storage_path, alt_text, display_order) values
  ('00000000-0000-4000-8000-0000000000d1',
     '00000000-0000-4000-8000-0000000000d1/aaaaaaaa-0000-4000-8000-000000000001.jpg', 'published', 0),
  ('00000000-0000-4000-8000-0000000000d2',
     '00000000-0000-4000-8000-0000000000d2/aaaaaaaa-0000-4000-8000-000000000002.png', 'draft', 0),
  ('00000000-0000-4000-8000-0000000000d3',
     '00000000-0000-4000-8000-0000000000d3/aaaaaaaa-0000-4000-8000-000000000003.webp', 'hidden', 0);

insert into storage.buckets (id, name, public) values ('pgtap-other', 'pgtap-other', false);

insert into storage.objects (bucket_id, name) values
  ('product-images', '00000000-0000-4000-8000-0000000000d1/aaaaaaaa-0000-4000-8000-000000000001.jpg'),
  ('product-images', '00000000-0000-4000-8000-0000000000d2/aaaaaaaa-0000-4000-8000-000000000002.png'),
  ('product-images', '00000000-0000-4000-8000-0000000000d3/aaaaaaaa-0000-4000-8000-000000000003.webp'),
  ('product-images', '00000000-0000-4000-8000-0000000000d1/aaaaaaaa-0000-4000-8000-000000000004.jpg'),
  ('pgtap-other', 'anything.txt');

-- Bucket and policies -------------------------------------------------------
select is((select public from storage.buckets where id = 'product-images'), false,
  'the bucket is private: no public URLs');
select is((select file_size_limit from storage.buckets where id = 'product-images'), 5242880::bigint,
  'the bucket limits files to 5 MiB');
select is((select allowed_mime_types from storage.buckets where id = 'product-images'),
  array['image/jpeg', 'image/png', 'image/webp'], 'the bucket accepts JPEG, PNG and WebP only');
select ok((select relrowsecurity from pg_class where oid = 'storage.objects'::regclass),
  'RLS is enabled on storage.objects');
select is((select count(*)::int from pg_policies
           where schemaname = 'storage' and tablename = 'objects'
             and policyname like 'product_images_objects_%'),
  5, 'five policies guard the bucket: public read, admin read, insert, update and delete');
select is((select count(*)::int from pg_policies
           where schemaname = 'storage' and tablename = 'objects'
             and policyname like 'product_images_objects_%' and 'anon' = any (roles)
             and cmd <> 'SELECT'),
  0, 'no policy lets anon write');

-- A row cannot claim another product's folder ---------------------------------
select throws_ok(
  $$ insert into public.product_images (product_id, storage_path, alt_text)
     values ('00000000-0000-4000-8000-0000000000d1',
             '00000000-0000-4000-8000-0000000000d2/aaaaaaaa-0000-4000-8000-000000000009.jpg', 'x') $$,
  '23514', null, 'an image row cannot point into another product''s folder');
select lives_ok(
  $$ insert into public.product_images (product_id, storage_path, alt_text)
     values ('00000000-0000-4000-8000-0000000000d1', 'products/legacy/front.jpg', 'x') $$,
  'free-form paths from the first catalog migration are still allowed');
delete from public.product_images where storage_path = 'products/legacy/front.jpg';
select has_index('public', 'product_images', 'product_images_storage_path_idx',
  'the storage policy can look rows up by path');

-- Visitor ---------------------------------------------------------------------
set local role anon;
select is(
  (select array_agg(name order by name) from storage.objects where bucket_id = 'product-images'),
  array['00000000-0000-4000-8000-0000000000d1/aaaaaaaa-0000-4000-8000-000000000001.jpg'],
  'a visitor reads only the image of a published product');
select is((select count(*)::int from storage.objects
           where name like '%0002.png' or name like '%0003.webp' or name like '%0004.jpg'),
  0, 'a visitor cannot read draft, hidden-category or unreferenced objects');
select is((select count(*)::int from storage.objects where bucket_id = 'pgtap-other'), 0,
  'a visitor cannot read other buckets');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('product-images', '00000000-0000-4000-8000-0000000000d1/aaaaaaaa-0000-4000-8000-0000000000a9.jpg') $$,
  '42501', null, 'a visitor cannot upload');
update storage.objects set name = name || 'x' where bucket_id = 'product-images';
delete from storage.objects where bucket_id = 'product-images';

-- Customer with forged claims ----------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated", "user_metadata": {"role": "admin"}, "app_metadata": {"role": "admin"}}';
select is((select count(*)::int from storage.objects where bucket_id = 'product-images'), 1,
  'a customer, even with forged role claims, reads only the published image');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('product-images', '00000000-0000-4000-8000-0000000000d1/aaaaaaaa-0000-4000-8000-0000000000a9.jpg') $$,
  '42501', null, 'a customer cannot upload, whatever the token says');
update storage.objects set name = name || 'x' where bucket_id = 'product-images';
delete from storage.objects where bucket_id = 'product-images';

-- Staff and technician ---------------------------------------------------------
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000f1", "role": "authenticated"}';
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('product-images', '00000000-0000-4000-8000-0000000000d1/aaaaaaaa-0000-4000-8000-0000000000a9.jpg') $$,
  '42501', null, 'staff cannot upload');
select is((select count(*)::int from storage.objects where bucket_id = 'product-images'), 1,
  'staff reads only the published image');
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000e1", "role": "authenticated"}';
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('product-images', '00000000-0000-4000-8000-0000000000d1/aaaaaaaa-0000-4000-8000-0000000000a9.jpg') $$,
  '42501', null, 'a technician cannot upload');
update storage.objects set name = name || 'x' where bucket_id = 'product-images';
delete from storage.objects where bucket_id = 'product-images';

-- Inactive admin -----------------------------------------------------------------
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000a2", "role": "authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'product-images'), 1,
  'an inactive admin reads only the published image');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('product-images', '00000000-0000-4000-8000-0000000000d1/aaaaaaaa-0000-4000-8000-0000000000a9.jpg') $$,
  '42501', null, 'an inactive admin cannot upload');
update storage.objects set name = name || 'x' where bucket_id = 'product-images';
delete from storage.objects where bucket_id = 'product-images';

-- Nobody above changed anything ------------------------------------------------
reset role;
select is((select count(*)::int from storage.objects where bucket_id = 'product-images'), 4,
  'no unauthorised role deleted an object');
select is((select count(*)::int from storage.objects where name like '%x'), 0,
  'no unauthorised role renamed an object');

-- Active admin -----------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000a1", "role": "authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'product-images'), 4,
  'an admin reads every object of the bucket, drafts and unreferenced files included');
select is((select count(*)::int from storage.objects where bucket_id = 'pgtap-other'), 0,
  'the admin policies do not reach other buckets');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values
       ('product-images', '00000000-0000-4000-8000-0000000000d1/bbbbbbbb-0000-4000-8000-000000000001.jpg'),
       ('product-images', '00000000-0000-4000-8000-0000000000d2/bbbbbbbb-0000-4000-8000-000000000002.png'),
       ('product-images', '00000000-0000-4000-8000-0000000000d1/bbbbbbbb-0000-4000-8000-000000000003.webp') $$,
  'an admin uploads JPEG, PNG and WebP into existing products'' folders');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('product-images', '00000000-0000-4000-8000-0000000000d1/bbbbbbbb-0000-4000-8000-000000000004.gif') $$,
  '42501', null, 'a GIF path is refused');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('product-images', '00000000-0000-4000-8000-0000000000d1/bbbbbbbb-0000-4000-8000-000000000005.svg') $$,
  '42501', null, 'an SVG path is refused');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('product-images', '00000000-0000-4000-8000-0000000000d1/front.jpg') $$,
  '42501', null, 'a file name that is not a UUID is refused');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('product-images', 'front.jpg') $$,
  '42501', null, 'a file outside any product folder is refused');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('product-images', '00000000-0000-4000-8000-0000000000d1/../bbbbbbbb-0000-4000-8000-000000000006.jpg') $$,
  '42501', null, 'path traversal is refused');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('product-images', '00000000-0000-4000-8000-0000000000d1/x/bbbbbbbb-0000-4000-8000-000000000007.jpg') $$,
  '42501', null, 'nested folders are refused');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('product-images', '00000000-0000-4000-8000-0000000000d1/BBBBBBBB-0000-4000-8000-000000000008.jpg') $$,
  '42501', null, 'upper-case names are refused');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('product-images', '00000000-0000-4000-8000-0000000000ee/bbbbbbbb-0000-4000-8000-000000000009.jpg') $$,
  '42501', null, 'a folder for a product that does not exist is refused');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('pgtap-other', '00000000-0000-4000-8000-0000000000d1/bbbbbbbb-0000-4000-8000-00000000000a.jpg') $$,
  '42501', null, 'an admin cannot write to another bucket through these policies');
select lives_ok(
  $$ update storage.objects
     set name = '00000000-0000-4000-8000-0000000000d2/bbbbbbbb-0000-4000-8000-0000000000b1.png'
     where name like '%bbbbbbbb-0000-4000-8000-000000000002.png' $$,
  'an admin may rename an object to another valid path');
select throws_ok(
  $$ update storage.objects set name = 'stolen.jpg'
     where name like '%bbbbbbbb-0000-4000-8000-000000000001.jpg' $$,
  '42501', null, 'an admin cannot move an object out of the product folders');
select lives_ok(
  $$ delete from storage.objects where name like '%/bbbbbbbb-%' $$,
  'an admin deletes uploaded objects');
select is((select count(*)::int from storage.objects where bucket_id = 'product-images'), 4,
  'only the admin''s own test uploads were deleted');
select lives_ok(
  $$ delete from storage.objects where name like '%aaaaaaaa-0000-4000-8000-000000000004.jpg' $$,
  'an admin deletes an unreferenced object');

-- Publication controls what visitors can read, immediately ---------------------
reset role;
set local role anon;
select is((select count(*)::int from storage.objects where bucket_id = 'product-images'), 1,
  'a visitor still sees exactly the published image');
reset role;
update public.products set is_published = false where slug = 'pgtap-published';
set local role anon;
select is((select count(*)::int from storage.objects where bucket_id = 'product-images'), 0,
  'unpublishing a product hides its images from visitors');
reset role;
update public.products set is_published = true where slug = 'pgtap-published';
update public.categories set is_active = false where slug = 'receivers';
set local role anon;
select is((select count(*)::int from storage.objects where bucket_id = 'product-images'), 0,
  'deactivating its category hides the images too');
reset role;
update public.categories set is_active = true where slug = 'receivers';
delete from public.product_images where product_id = '00000000-0000-4000-8000-0000000000d1';
set local role anon;
select is((select count(*)::int from storage.objects where bucket_id = 'product-images'), 0,
  'an object nobody points to any more is not readable by visitors');
reset role;
delete from public.products where slug = 'pgtap-published';
select is((select count(*)::int from public.product_images
           where product_id = '00000000-0000-4000-8000-0000000000d1'), 0,
  'deleting a product removes its image rows (its files are removed by the application first)');

select * from finish();
rollback;
