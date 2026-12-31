-- pgTAP tests for technician accounts (20261227120000). Everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(70);

-- Fixtures ------------------------------------------------------------------
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'tech-owner@test.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-0000000000d2', 'tech-admin@test.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-0000000000d3', 'tech-target@test.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-0000000000d4', 'tech-other@test.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-0000000000d5', 'tech-unconfirmed@test.invalid', null, '{}'),
  ('00000000-0000-4000-8000-0000000000d6', 'tech-second@test.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-0000000000d7', 'tech-customer@test.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-0000000000d8', 'tech-owner2@test.invalid', now(), '{}');

update public.profiles set role = 'owner'
  where id in ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d8');
update public.profiles set role = 'admin'
  where id = '00000000-0000-4000-8000-0000000000d2';
-- The customer starts inactive, to prove granting refuses instead of
-- silently reactivating (20261231140000).
update public.profiles set is_active = false
  where id = '00000000-0000-4000-8000-0000000000d7';
-- The second technician is linked directly, as if granted earlier.
update public.profiles set role = 'technician'
  where id = '00000000-0000-4000-8000-0000000000d6';

insert into public.technicians
  (id, name, slug, phone, whatsapp, specialties, service_areas, is_published, is_active, sort_order, profile_id) values
  -- Draft and deactivated by the shop: the linked technician still sees it.
  ('00000000-0000-4000-8000-000000000b01', 'Linked tech', 'techacct-linked', '01012345678', '01112345678',
     array['Receivers'], array['Cairo'], false, false, 1, null),
  ('00000000-0000-4000-8000-000000000b02', 'Free tech', 'techacct-free', '01012345679', null,
     array['Dishes'], array['Giza'], false, true, 2, null),
  ('00000000-0000-4000-8000-000000000b03', 'Second tech', 'techacct-second', '01212345678', null,
     array['Dishes'], array['Giza'], true, true, 3, '00000000-0000-4000-8000-0000000000d6');

insert into storage.objects (bucket_id, name) values
  ('technician-photos', '00000000-0000-4000-8000-000000000b01/00000000-0000-4000-8000-0000000000f1.jpg'),
  ('technician-photos', '00000000-0000-4000-8000-000000000b02/00000000-0000-4000-8000-0000000000f2.jpg'),
  ('technician-photos', '00000000-0000-4000-8000-000000000b03/00000000-0000-4000-8000-0000000000f3.jpg');

-- Structure -----------------------------------------------------------------
select ok(has_column('public', 'technicians', 'profile_id'),
  'technicians.profile_id exists');
select ok(not has_column_privilege('anon', 'public.technicians', 'profile_id', 'select'),
  'anon: cannot read the linked account id');
select ok(has_column_privilege('authenticated', 'public.technicians', 'profile_id', 'select'),
  'authenticated: may read profile_id (RLS picks the rows)');
select ok(not has_column_privilege('authenticated', 'public.technicians', 'profile_id', 'insert, update'),
  'authenticated: cannot write profile_id through the API');
select ok(
  not has_function_privilege('anon', 'public.grant_technician_by_email(text, uuid)', 'execute'),
  'anon: cannot grant the technician role');
select ok(
  has_function_privilege('authenticated', 'public.grant_technician_by_email(text, uuid)', 'execute'),
  'authenticated: may call the guarded RPC');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prosecdef
     and not coalesce(p.proconfig, '{}') && array['search_path=""']
     and p.proname in ('is_active_technician', 'list_accounts', 'grant_admin_by_email',
                       'grant_technician_by_email', 'set_account_access')),
  0, 'security definer functions pin an empty search_path');
select is((select count(*)::int from pg_policies where tablename = 'technicians'), 3,
  'exactly three policies exist on technicians (public, admin, technician self read)');

-- Owner grants the technician role -------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d1", "role": "authenticated"}';

select ok(not (select private.is_active_technician()), 'the owner is not a technician');
select lives_ok(
  $$ select * from public.grant_technician_by_email(
       ' Tech-Target@Test.Invalid ', '00000000-0000-4000-8000-000000000b01') $$,
  'owner grants technician by email and links the record');
reset role;
select is((select role::text from public.profiles
           where id = '00000000-0000-4000-8000-0000000000d3'),
  'technician', 'granted account became technician');
select ok((select is_active from public.profiles
           where id = '00000000-0000-4000-8000-0000000000d3'),
  'granted account is active');
select is((select profile_id from public.technicians
           where id = '00000000-0000-4000-8000-000000000b01'),
  '00000000-0000-4000-8000-0000000000d3'::uuid, 'the record is linked to the account');
select throws_ok(
  $$ update public.technicians set profile_id = '00000000-0000-4000-8000-0000000000d3'
     where id = '00000000-0000-4000-8000-000000000b02' $$,
  '23505', null, 'one account cannot link to two records');

set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d1", "role": "authenticated"}';

select is(
  (select technician_id from public.list_accounts()
   where id = '00000000-0000-4000-8000-0000000000d3'),
  '00000000-0000-4000-8000-000000000b01'::uuid, 'list_accounts returns the linked record id');
select is(
  (select technician_name from public.list_accounts()
   where id = '00000000-0000-4000-8000-0000000000d3'),
  'Linked tech', 'list_accounts returns the linked record name');
select lives_ok(
  $$ select * from public.grant_technician_by_email(
       'tech-target@test.invalid', '00000000-0000-4000-8000-000000000b01') $$,
  're-granting the same account and record is a no-op');
select throws_ok(
  $$ select * from public.grant_technician_by_email(
       'tech-other@test.invalid', '00000000-0000-4000-8000-000000000b01') $$,
  '23505', 'technician_already_linked', 'a linked record cannot go to another account');
select throws_ok(
  $$ select * from public.grant_technician_by_email(
       'tech-target@test.invalid', '00000000-0000-4000-8000-000000000b02') $$,
  '23505', 'account_already_linked', 'a linked account cannot take another record');
select throws_ok(
  $$ select * from public.grant_technician_by_email(
       'tech-other@test.invalid', '00000000-0000-4000-8000-000000000b99') $$,
  'P0002', 'technician_not_found', 'an unknown technician record is refused');
select throws_ok(
  $$ select * from public.grant_technician_by_email(
       'nobody@test.invalid', '00000000-0000-4000-8000-000000000b02') $$,
  'P0002', 'account_not_found', 'an unknown email is refused');
select throws_ok(
  $$ select * from public.grant_technician_by_email(
       'tech-unconfirmed@test.invalid', '00000000-0000-4000-8000-000000000b02') $$,
  '42501', 'email_not_confirmed', 'an unconfirmed account is refused distinctly');
select throws_ok(
  $$ select * from public.grant_technician_by_email(
       'tech-owner@test.invalid', '00000000-0000-4000-8000-000000000b02') $$,
  '42501', 'cannot_modify_self', 'the owner cannot grant themselves');
select throws_ok(
  $$ select * from public.grant_technician_by_email(
       'tech-owner2@test.invalid', '00000000-0000-4000-8000-000000000b02') $$,
  '42501', 'cannot_modify_owner', 'another owner cannot be made a technician');
select throws_ok(
  $$ select * from public.grant_technician_by_email(
       'tech-admin@test.invalid', '00000000-0000-4000-8000-000000000b02') $$,
  '42501', 'account_is_admin', 'a shop manager is never demoted by the grant form');
select throws_ok(
  $$ select * from public.grant_technician_by_email(
       'tech-customer@test.invalid', '00000000-0000-4000-8000-000000000b02') $$,
  '42501', 'account_inactive', 'a deactivated account is refused, not reactivated');

-- An admin is not the owner ---------------------------------------------------
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d2", "role": "authenticated"}';

select throws_ok(
  $$ select * from public.grant_technician_by_email(
       'tech-other@test.invalid', '00000000-0000-4000-8000-000000000b02') $$,
  '42501', 'owner_required', 'an admin cannot grant the technician role');
select lives_ok(
  $$ update public.technicians set slug = 'techacct-free-2', phone = '01512345678',
       whatsapp = '01512345678', sort_order = 9
     where id = '00000000-0000-4000-8000-000000000b02' $$,
  'an admin still edits the shop-controlled columns');

-- The linked technician: own record only --------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d3", "role": "authenticated"}';

select ok((select private.is_active_technician()), 'the linked technician is recognised');
select is((select count(*)::int from public.technicians where slug = 'techacct-linked'), 1,
  'the technician reads their own draft, deactivated record');
select is((select count(*)::int from public.technicians where slug like 'techacct-free%'), 0,
  'the technician cannot read another draft record');
-- Direct self-edits are closed: proposals go through change requests and
-- the owner's approval, so every update below matches no rows and the
-- record (name, bio, phone, photo, publication) stays exactly as it was.
select lives_ok(
  $$ update public.technicians
     set name = 'Linked tech renamed', description = 'About me',
         specialties = array['Receivers', 'Screens'], service_areas = array['Cairo', 'Zagazig'],
         photo_path = '00000000-0000-4000-8000-000000000b01/00000000-0000-4000-8000-0000000000f1.jpg'
     where id = '00000000-0000-4000-8000-000000000b01' $$,
  'a technician direct edit matches no rows');
select is((select name from public.technicians where slug = 'techacct-linked'),
  'Linked tech', 'the name is unchanged without owner approval');
select lives_ok(
  $$ update public.technicians set slug = 'hacked'
     where id = '00000000-0000-4000-8000-000000000b01' $$,
  'a technician slug update matches no rows');
select lives_ok(
  $$ update public.technicians set phone = '01512345678'
     where id = '00000000-0000-4000-8000-000000000b01' $$,
  'a technician phone update matches no rows (it needs a change request)');
select lives_ok(
  $$ update public.technicians set whatsapp = '01512345678'
     where id = '00000000-0000-4000-8000-000000000b01' $$,
  'a technician WhatsApp update matches no rows');
select lives_ok(
  $$ update public.technicians set is_published = true
     where id = '00000000-0000-4000-8000-000000000b01' $$,
  'a technician cannot publish themselves');
select lives_ok(
  $$ update public.technicians set is_active = true
     where id = '00000000-0000-4000-8000-000000000b01' $$,
  'a technician cannot activate their record');
select lives_ok(
  $$ update public.technicians set sort_order = 0
     where id = '00000000-0000-4000-8000-000000000b01' $$,
  'a technician sort order update matches no rows');
select throws_ok(
  $$ update public.technicians set profile_id = null
     where id = '00000000-0000-4000-8000-000000000b01' $$,
  '42501', null, 'the technician cannot unlink themselves (no column grant)');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('x', 'techacct-made', '01012345670', array['a'], array['b']) $$,
  '42501', null, 'the technician cannot create a record');
select lives_ok(
  $$ delete from public.technicians where id = '00000000-0000-4000-8000-000000000b01' $$,
  'a technician delete matches no rows');

-- Even with a widened grant, there is no update policy for a technician.
reset role;
grant update (profile_id) on table public.technicians to authenticated;
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d3", "role": "authenticated"}';
select lives_ok(
  $$ update public.technicians set profile_id = null
     where id = '00000000-0000-4000-8000-000000000b01' $$,
  'unlinking matches no rows even with a widened grant');
reset role;
revoke update (profile_id) on table public.technicians from authenticated;
select is((select count(*)::int from public.technicians
           where id = '00000000-0000-4000-8000-000000000b01'),
  1, 'the record survived the delete attempt');

-- The linked technician: photo files in their own folder only ------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d3", "role": "authenticated"}';

select is((select count(*)::int from storage.objects
           where bucket_id = 'technician-photos'
             and name like '00000000-0000-4000-8000-000000000b01/%'),
  1, 'the technician reads photos in their own folder, draft included');
select is((select count(*)::int from storage.objects
           where bucket_id = 'technician-photos'
             and name like '00000000-0000-4000-8000-000000000b02/%'),
  0, 'the technician cannot read another draft folder');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('technician-photos',
       '00000000-0000-4000-8000-000000000b01/00000000-0000-4000-8000-0000000000f9.jpg') $$,
  'the technician uploads into their own folder');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('technician-photos',
       '00000000-0000-4000-8000-000000000b02/00000000-0000-4000-8000-0000000000f9.jpg') $$,
  '42501', null, 'the technician cannot upload into another folder');
select lives_ok(
  $$ update storage.objects
     set name = '00000000-0000-4000-8000-000000000b01/00000000-0000-4000-8000-0000000000fa.jpg'
     where bucket_id = 'technician-photos'
       and name = '00000000-0000-4000-8000-000000000b01/00000000-0000-4000-8000-0000000000f9.jpg' $$,
  'the technician renames a photo inside their own folder');
select throws_ok(
  $$ update storage.objects
     set name = '00000000-0000-4000-8000-000000000b02/00000000-0000-4000-8000-0000000000fa.jpg'
     where bucket_id = 'technician-photos'
       and name = '00000000-0000-4000-8000-000000000b01/00000000-0000-4000-8000-0000000000fa.jpg' $$,
  '42501', null, 'the technician cannot move a photo into another folder');
select lives_ok(
  $$ delete from storage.objects
     where bucket_id = 'technician-photos'
       and name = '00000000-0000-4000-8000-000000000b01/00000000-0000-4000-8000-0000000000fa.jpg' $$,
  'the technician deletes a photo in their own folder');

-- A customer gets none of this --------------------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d7", "role": "authenticated"}';

select ok(not (select private.is_active_technician()), 'a customer is not a technician');
select is((select count(*)::int from public.technicians where slug = 'techacct-linked'), 0,
  'a customer cannot read the draft linked record');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('technician-photos',
       '00000000-0000-4000-8000-000000000b01/00000000-0000-4000-8000-0000000000fb.jpg') $$,
  '42501', null, 'a customer cannot upload a technician photo');

-- Role changes through set_account_access ---------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d1", "role": "authenticated"}';

select lives_ok(
  $$ select * from public.set_account_access(
       '00000000-0000-4000-8000-0000000000d3', 'technician', false) $$,
  'the owner deactivates a technician, keeping the role');
select is(
  (select technician_id from public.list_accounts()
   where id = '00000000-0000-4000-8000-0000000000d3'),
  '00000000-0000-4000-8000-000000000b01'::uuid, 'deactivation keeps the link');

set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d3", "role": "authenticated"}';
select ok(not (select private.is_active_technician()),
  'a deactivated technician account is not recognised');
select is((select count(*)::int from public.technicians where slug = 'techacct-linked'), 0,
  'a deactivated technician cannot read their draft record');

set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d1", "role": "authenticated"}';
select lives_ok(
  $$ select * from public.set_account_access(
       '00000000-0000-4000-8000-0000000000d3', 'technician', true) $$,
  'the owner reactivates the linked technician');
select throws_ok(
  $$ select * from public.set_account_access(
       '00000000-0000-4000-8000-0000000000d4', 'technician', true) $$,
  '42501', 'technician_not_linked', 'technician without a link is refused here');
select lives_ok(
  $$ select * from public.set_account_access(
       '00000000-0000-4000-8000-0000000000d3', 'admin', true) $$,
  'the owner promotes the technician to admin');
select is(
  (select technician_id from public.list_accounts()
   where id = '00000000-0000-4000-8000-0000000000d3'),
  null, 'changing the role away from technician unlinks the record');
select throws_ok(
  $$ select * from public.set_account_access(
       '00000000-0000-4000-8000-0000000000d4', 'staff', true) $$,
  '42501', 'role_not_manageable', 'staff is still not manageable from the app');
select lives_ok(
  $$ select * from public.grant_admin_by_email('tech-second@test.invalid') $$,
  'the owner grants admin to the second technician by email');
reset role;
select is((select profile_id from public.technicians
           where id = '00000000-0000-4000-8000-000000000b03'),
  null, 'granting admin unlinks the technician record');
select is((select role::text from public.profiles
           where id = '00000000-0000-4000-8000-0000000000d6'),
  'admin', 'the second technician became admin');

-- Deleting the account unlinks, never deletes, the record -----------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d1", "role": "authenticated"}';
-- The account is an admin now: the grant form refuses to demote it, so the
-- owner lowers the role first, exactly as the refusal message says.
select lives_ok(
  $$ select * from public.set_account_access(
       '00000000-0000-4000-8000-0000000000d3', 'customer', true) $$,
  'the owner lowers the admin back to customer first');
select lives_ok(
  $$ select * from public.grant_technician_by_email(
       'tech-target@test.invalid', '00000000-0000-4000-8000-000000000b01') $$,
  'the owner links the record again');
reset role;
delete from auth.users where id = '00000000-0000-4000-8000-0000000000d3';
select is((select profile_id from public.technicians
           where id = '00000000-0000-4000-8000-000000000b01'),
  null, 'deleting the account unlinks the record');
select is((select count(*)::int from public.technicians
           where id = '00000000-0000-4000-8000-000000000b01'),
  1, 'the technician record itself survives');

select * from finish();
rollback;
