-- pgTAP tests for technician change requests (20261231120000).
-- Everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(27);

-- Fixtures ------------------------------------------------------------------
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'chg-owner@test.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-0000000000d2', 'chg-admin@test.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-0000000000d3', 'chg-tech@test.invalid', now(), '{}');

update public.profiles set role = 'owner'
  where id = '00000000-0000-4000-8000-0000000000d1';
update public.profiles set role = 'admin'
  where id = '00000000-0000-4000-8000-0000000000d2';
update public.profiles set role = 'technician'
  where id = '00000000-0000-4000-8000-0000000000d3';

insert into public.technicians
  (id, name, slug, phone, description, specialties, service_areas,
   is_published, is_active, sort_order, profile_id, photo_path) values
  ('00000000-0000-4000-8000-000000000b01', 'Change tech', 'chg-linked', '01012345678',
     'Old bio', array['Receivers'], array['Cairo'], true, true, 1,
     '00000000-0000-4000-8000-0000000000d3',
     '00000000-0000-4000-8000-000000000b01/00000000-0000-4000-8000-0000000000f1.jpg'),
  ('00000000-0000-4000-8000-000000000b02', 'Other tech', 'chg-other', '01012345679',
     null, array['Dishes'], array['Giza'], true, true, 2, null, null);

-- Structure -----------------------------------------------------------------
select ok(has_table('public', 'technician_change_requests'),
  'technician_change_requests exists');
select ok(not has_table_privilege('anon', 'public.technician_change_requests', 'select'),
  'anon: cannot read change requests');
select ok(not has_column_privilege(
    'authenticated', 'public.technician_change_requests', 'status', 'insert, update'),
  'authenticated: cannot write the request status through the API');
select ok(not has_function_privilege(
    'anon', 'public.approve_technician_change(uuid)', 'execute'),
  'anon: cannot approve a change request');
select ok(has_function_privilege(
    'authenticated', 'public.approve_technician_change(uuid)', 'execute'),
  'authenticated: may call the guarded approve RPC');
select is((select count(*)::int from pg_policies
           where tablename = 'technician_change_requests'), 5,
  'exactly five policies exist (technician own CRUD, owner read)');

-- The technician proposes ----------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d3", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.technician_change_requests
       (technician_id, requested_by, description_changed, new_description,
        phone_changed, new_phone, photo_change, new_photo_path)
     values ('00000000-0000-4000-8000-000000000b01',
             '00000000-0000-4000-8000-0000000000d3',
             true, 'New bio', true, '01112345678', 'replace',
             '00000000-0000-4000-8000-000000000b01/00000000-0000-4000-8000-0000000000f2.jpg') $$,
  'the technician proposes bio, phone and photo in one pending request');
select throws_ok(
  $$ insert into public.technician_change_requests
       (technician_id, requested_by, phone_changed, new_phone)
     values ('00000000-0000-4000-8000-000000000b01',
             '00000000-0000-4000-8000-0000000000d3', true, '01212345678') $$,
  '23505', null, 'a second pending request for the same technician is refused');
select throws_ok(
  $$ insert into public.technician_change_requests
       (technician_id, requested_by, phone_changed, new_phone)
     values ('00000000-0000-4000-8000-000000000b02',
             '00000000-0000-4000-8000-0000000000d3', true, '01212345678') $$,
  '42501', null, 'the technician cannot propose changes for another record');
select is((select count(*)::int from public.technician_change_requests), 1,
  'the technician reads their own pending request');
select lives_ok(
  $$ update public.technician_change_requests set new_phone = '01512345678'
     where technician_id = '00000000-0000-4000-8000-000000000b01' $$,
  'the technician edits their pending request in place');
select throws_ok(
  $$ select * from public.approve_technician_change(
       (select id from public.technician_change_requests
        where technician_id = '00000000-0000-4000-8000-000000000b01')) $$,
  '42501', 'owner_required', 'the technician cannot approve their own request');

-- An admin is not the owner ---------------------------------------------------
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d2", "role": "authenticated"}';

select is((select count(*)::int from public.technician_change_requests), 0,
  'an admin cannot read change requests');
select throws_ok(
  $$ select * from public.approve_technician_change(
       '00000000-0000-4000-8000-0000000000e1') $$,
  '42501', 'owner_required', 'an admin cannot approve a change request');

-- The owner approves ----------------------------------------------------------
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d1", "role": "authenticated"}';

select is((select count(*)::int from public.technician_change_requests), 1,
  'the owner reads the pending request');
select lives_ok(
  $$ select * from public.approve_technician_change(
       (select id from public.technician_change_requests
        where technician_id = '00000000-0000-4000-8000-000000000b01')) $$,
  'the owner approves the request');

reset role;
select is((select description from public.technicians
           where id = '00000000-0000-4000-8000-000000000b01'),
  'New bio', 'approval publishes the new bio');
select is((select phone from public.technicians
           where id = '00000000-0000-4000-8000-000000000b01'),
  '01512345678', 'approval publishes the edited phone');
select is((select photo_path from public.technicians
           where id = '00000000-0000-4000-8000-000000000b01'),
  '00000000-0000-4000-8000-000000000b01/00000000-0000-4000-8000-0000000000f2.jpg',
  'approval publishes the new photo');
select is((select status from public.technician_change_requests
           where technician_id = '00000000-0000-4000-8000-000000000b01'),
  'approved', 'the request is marked approved');

-- The owner rejects the next one ----------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d3", "role": "authenticated"}';
select lives_ok(
  $$ insert into public.technician_change_requests
       (technician_id, requested_by, phone_changed, new_phone)
     values ('00000000-0000-4000-8000-000000000b01',
             '00000000-0000-4000-8000-0000000000d3', true, '01098765432') $$,
  'the technician proposes again after the approval');

set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d1", "role": "authenticated"}';
select lives_ok(
  $$ select * from public.reject_technician_change(
       (select id from public.technician_change_requests
        where technician_id = '00000000-0000-4000-8000-000000000b01'
          and status = 'pending')) $$,
  'the owner rejects the request');

reset role;
select is((select phone from public.technicians
           where id = '00000000-0000-4000-8000-000000000b01'),
  '01512345678', 'rejection leaves the phone untouched');
select is((select status from public.technician_change_requests
           where technician_id = '00000000-0000-4000-8000-000000000b01'
           order by created_at desc limit 1),
  'rejected', 'the request is marked rejected');

set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d1", "role": "authenticated"}';
select throws_ok(
  $$ select * from public.approve_technician_change(
       (select id from public.technician_change_requests
        where technician_id = '00000000-0000-4000-8000-000000000b01'
        order by created_at desc limit 1)) $$,
  '23505', 'change_request_not_pending', 'a reviewed request cannot be approved again');

-- Direct self-edits stay closed ------------------------------------------------
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d3", "role": "authenticated"}';
select lives_ok(
  $$ update public.technicians set name = 'Renamed directly'
     where id = '00000000-0000-4000-8000-000000000b01' $$,
  'a technician direct name update matches no rows');
reset role;
select is((select name from public.technicians
           where id = '00000000-0000-4000-8000-000000000b01'),
  'Change tech', 'the name only changes through the shop');

select * from finish();
rollback;
