-- pgTAP tests for the technician photo (20261226160000). Everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a1', 'photo-admin@test.invalid', '{}'),
  ('00000000-0000-4000-8000-0000000000c1', 'photo-customer@test.invalid', '{}');

update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-0000000000a1';

insert into public.technicians
  (id, name, slug, phone, specialties, service_areas, is_published, is_active, photo_path) values
  ('00000000-0000-4000-8000-000000000b01', 'Published', 'photo-published', '01012345678',
     array['a'], array['b'], true, true,
     '00000000-0000-4000-8000-000000000b01/00000000-0000-4000-8000-0000000000f1.jpg'),
  ('00000000-0000-4000-8000-000000000b02', 'Draft', 'photo-draft', '01012345679',
     array['a'], array['b'], false, true,
     '00000000-0000-4000-8000-000000000b02/00000000-0000-4000-8000-0000000000f2.jpg');

insert into storage.objects (bucket_id, name) values
  ('technician-photos', '00000000-0000-4000-8000-000000000b01/00000000-0000-4000-8000-0000000000f1.jpg'),
  ('technician-photos', '00000000-0000-4000-8000-000000000b02/00000000-0000-4000-8000-0000000000f2.jpg');

select ok((select not public from storage.buckets where id = 'technician-photos'),
  'the technician-photos bucket is private');
select is((select file_size_limit from storage.buckets where id = 'technician-photos'),
  5242880::bigint, 'the bucket caps files at 5 MiB');
select ok(has_column_privilege('authenticated', 'public.technicians', 'photo_path', 'update'),
  'authenticated: may update photo_path (RLS limits it to admins)');
select ok(not has_column_privilege('anon', 'public.technicians', 'photo_path', 'update'),
  'anon: may not update photo_path');
select throws_ok(
  $$ update public.technicians
     set photo_path = '00000000-0000-4000-8000-000000000b02/00000000-0000-4000-8000-0000000000f9.jpg'
     where slug = 'photo-published' $$,
  '23514', null, 'a photo path in another technician folder is rejected');

-- Visitors see only the published, active technician photo.
set local role anon;
select is((select count(*)::int from storage.objects where bucket_id = 'technician-photos'), 1,
  'anon: reads the published technician photo only');
reset role;

-- A signed-in customer is no better.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'technician-photos'), 1,
  'customer: reads the published technician photo only');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('technician-photos',
       '00000000-0000-4000-8000-000000000b01/00000000-0000-4000-8000-0000000000f3.jpg') $$,
  '42501', null, 'customer: cannot upload a technician photo');
reset role;

-- The admin reads both and may upload into an existing technician folder.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'technician-photos'), 2,
  'admin: reads draft photos too');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('technician-photos',
       '00000000-0000-4000-8000-000000000b01/00000000-0000-4000-8000-0000000000f3.jpg') $$,
  'admin: uploads into an existing technician folder');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('technician-photos',
       '00000000-0000-4000-8000-000000000b99/00000000-0000-4000-8000-0000000000f4.jpg') $$,
  '42501', null, 'admin: cannot upload into a folder with no technician');
select lives_ok(
  $$ delete from storage.objects
     where bucket_id = 'technician-photos'
       and name = '00000000-0000-4000-8000-000000000b02/00000000-0000-4000-8000-0000000000f2.jpg' $$,
  'admin: deletes a technician photo');
reset role;

select * from finish();
rollback;
