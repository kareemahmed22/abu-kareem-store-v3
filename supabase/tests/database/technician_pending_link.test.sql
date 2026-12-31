-- pgTAP tests for the pending technician account link (20261231130000).
-- Everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(40);

-- Fixtures ------------------------------------------------------------------
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000e1', 'pend-owner@test.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-0000000000e2', 'pend-manager@test.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-0000000000e3', 'pend-manager2@test.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-0000000000e4', 'pend-customer@test.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-0000000000e5', 'pend-inactive@test.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-0000000000e6', 'pend-plain@test.invalid', now(), '{}');

update public.profiles set role = 'owner'
  where id = '00000000-0000-4000-8000-0000000000e1';
update public.profiles set role = 'admin'
  where id in ('00000000-0000-4000-8000-0000000000e2',
               '00000000-0000-4000-8000-0000000000e3');
update public.profiles set is_active = false
  where id = '00000000-0000-4000-8000-0000000000e5';

-- Structure -----------------------------------------------------------------
select ok(has_column('public', 'technicians', 'pending_email'),
  'technicians.pending_email exists');
select ok(not has_column_privilege('anon', 'public.technicians', 'pending_email', 'select'),
  'anon: cannot read the pending email');
select ok(not has_column_privilege('authenticated', 'public.technicians', 'pending_email', 'select, insert, update'),
  'authenticated: cannot read or write the pending email through the API');
select ok(
  not has_function_privilege('anon',
    'public.create_technician_with_account_link(text, text, text, text, text, text[], text[], boolean, text)',
    'execute'),
  'anon: cannot create a technician with a link');
select ok(
  has_function_privilege('authenticated',
    'public.create_technician_with_account_link(text, text, text, text, text, text[], text[], boolean, text)',
    'execute'),
  'authenticated: may call the guarded create RPC');
select ok(
  not has_function_privilege('anon', 'public.set_technician_account_email(uuid, text)', 'execute')
  and not has_function_privilege('anon', 'public.list_technician_account_links()', 'execute'),
  'anon: cannot set or list account links');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prosecdef
     and not coalesce(p.proconfig, '{}') && array['search_path=""']
     and p.proname in ('link_technician_by_email', 'create_technician_with_account_link',
                       'set_technician_account_email', 'list_technician_account_links',
                       'claim_pending_technician_link')),
  0, 'security definer functions pin an empty search_path');
select ok(exists (
    select 1 from pg_trigger
    where tgname = 'on_auth_user_technician_claim' and not tgisinternal),
  'the registration claim trigger exists');

-- The manager adds technicians from the site ---------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000e2", "role": "authenticated"}';

select is(
  (select link_status from public.create_technician_with_account_link(
     'Pending Tech', 'pend-pending', '01012345678', null, null,
     array['Dishes'], array['Cairo'], true, ' Wait@Test.Invalid ')),
  'pending', 'manager adds a technician with an unregistered email: pending');
select is(
  (select link_status from public.create_technician_with_account_link(
     'Linked Tech', 'pend-linked', '01012345679', null, null,
     array['Dishes'], array['Cairo'], true, 'pend-customer@test.invalid')),
  'linked', 'manager adds a technician whose account exists: linked at once');
select is(
  (select link_status from public.create_technician_with_account_link(
     'No Account Tech', 'pend-none', '01012345670', null, null,
     array['Dishes'], array['Cairo'], false, null)),
  'none', 'manager adds a technician without an email: no link');
reset role;
select is((select pending_email from public.technicians where slug = 'pend-pending'),
  'wait@test.invalid', 'the pending email is stored normalised');
select is((select profile_id from public.technicians where slug = 'pend-linked'),
  '00000000-0000-4000-8000-0000000000e4'::uuid, 'the existing account is linked');
select is((select role::text from public.profiles
           where id = '00000000-0000-4000-8000-0000000000e4'),
  'technician', 'the linked account got the technician role');

set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000e2", "role": "authenticated"}';
select throws_ok(
  $$ select * from public.create_technician_with_account_link(
       'Copy Tech', 'pend-copy', '01012345671', null, null,
       array['Dishes'], array['Cairo'], true, 'wait@test.invalid') $$,
  '23505', 'pending_email_taken', 'one pending email waits on one record only');
select throws_ok(
  $$ select * from public.create_technician_with_account_link(
       'Self Tech', 'pend-self', '01012345671', null, null,
       array['Dishes'], array['Cairo'], true, 'pend-manager@test.invalid') $$,
  '42501', 'cannot_modify_self', 'the manager cannot link their own account');
select throws_ok(
  $$ select * from public.create_technician_with_account_link(
       'Owner Tech', 'pend-owner', '01012345671', null, null,
       array['Dishes'], array['Cairo'], true, 'pend-owner@test.invalid') $$,
  '42501', 'cannot_modify_owner', 'the owner account cannot become a technician');
select throws_ok(
  $$ select * from public.create_technician_with_account_link(
       'Manager Tech', 'pend-manager', '01012345671', null, null,
       array['Dishes'], array['Cairo'], true, 'pend-manager2@test.invalid') $$,
  '42501', 'account_is_admin', 'a manager account is never demoted by adding a technician');
select throws_ok(
  $$ select * from public.create_technician_with_account_link(
       'Inactive Tech', 'pend-inactive', '01012345671', null, null,
       array['Dishes'], array['Cairo'], true, 'pend-inactive@test.invalid') $$,
  '42501', 'account_inactive', 'a deactivated account is refused, not reactivated');
reset role;
select is((select count(*)::int from public.technicians where slug like 'pend-%'),
  3, 'refused links created no records (the create is atomic)');

-- A plain customer cannot use the RPCs ---------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000e6", "role": "authenticated"}';
select throws_ok(
  $$ select * from public.create_technician_with_account_link(
       'Sneaky Tech', 'pend-sneaky', '01012345671', null, null,
       array['Dishes'], array['Cairo'], true, null) $$,
  '42501', 'admin_required', 'a customer cannot add a technician');
select throws_ok(
  $$ select * from public.list_technician_account_links() $$,
  '42501', 'admin_required', 'a customer cannot list pending emails');
reset role;

-- Registration claims the pending link ---------------------------------------
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000e7', 'wait@test.invalid', now(), '{}');
select is((select profile_id from public.technicians where slug = 'pend-pending'),
  '00000000-0000-4000-8000-0000000000e7'::uuid,
  'registering confirmed with the pending email links the record');
select is((select pending_email from public.technicians where slug = 'pend-pending'),
  null, 'the pending email is cleared after the claim');
select is((select role::text from public.profiles
           where id = '00000000-0000-4000-8000-0000000000e7'),
  'technician', 'the claim grants the technician role with no shop step');

-- An unconfirmed registration claims nothing until confirmation --------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000e2", "role": "authenticated"}';
select is(
  (select link_status from public.set_technician_account_email(
     (select id from public.technicians where slug = 'pend-none'),
     'later@test.invalid')),
  'pending', 'the edit form saves a pending email on an existing record');
reset role;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000e8', 'later@test.invalid', null, '{}');
select is((select pending_email from public.technicians where slug = 'pend-none'),
  'later@test.invalid', 'an unconfirmed registration does not claim the link');
select is((select role::text from public.profiles
           where id = '00000000-0000-4000-8000-0000000000e8'),
  'customer', 'the unconfirmed account stays a customer');
update auth.users set email_confirmed_at = now()
  where id = '00000000-0000-4000-8000-0000000000e8';
select is((select profile_id from public.technicians where slug = 'pend-none'),
  '00000000-0000-4000-8000-0000000000e8'::uuid,
  'confirming the email claims the pending link');

-- The claim never demotes a manager ------------------------------------------
insert into public.technicians
  (name, slug, phone, specialties, service_areas, pending_email) values
  ('Boss Pending', 'pend-boss', '01012345672', array['Dishes'], array['Cairo'],
   'boss-wait@test.invalid');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000e9', 'boss-wait@test.invalid', null, '{}');
update public.profiles set role = 'admin'
  where id = '00000000-0000-4000-8000-0000000000e9';
update auth.users set email_confirmed_at = now()
  where id = '00000000-0000-4000-8000-0000000000e9';
select is((select role::text from public.profiles
           where id = '00000000-0000-4000-8000-0000000000e9'),
  'admin', 'the claim never demotes a manager');
select is((select pending_email from public.technicians where slug = 'pend-boss'),
  'boss-wait@test.invalid', 'the refused claim leaves the email pending');

-- Edit-form link management ----------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000e2", "role": "authenticated"}';
select is(
  (select link_status from public.set_technician_account_email(
     (select id from public.technicians where slug = 'pend-linked'),
     'pend-customer@test.invalid')),
  'linked', 're-saving a linked record with its own email is a no-op');
select throws_ok(
  $$ select * from public.set_technician_account_email(
       (select id from public.technicians where slug = 'pend-linked'),
       'someone-else@test.invalid') $$,
  '23505', 'technician_already_linked', 'a linked record cannot be re-pointed from the edit form');
select is(
  (select link_status from public.set_technician_account_email(
     (select id from public.technicians where slug = 'pend-boss'), '')),
  'none', 'clearing the email removes the pending link');
select is(
  (select count(*)::int from public.list_technician_account_links()
   where link_status = 'linked'),
  3, 'the manager lists linked records with their account emails');
select throws_ok(
  $$ update public.technicians set pending_email = 'direct@test.invalid'
     where slug = 'pend-linked' $$,
  '42501', null, 'even a manager cannot write pending_email directly through the API');
reset role;

-- Owner RPCs stay consistent with pending emails ------------------------------
insert into public.technicians
  (name, slug, phone, specialties, service_areas, pending_email) values
  ('Grant Pending', 'pend-grant', '01012345673', array['Dishes'], array['Cairo'],
   'pend-plain@test.invalid');
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000e1", "role": "authenticated"}';
select lives_ok(
  $$ select * from public.grant_technician_by_email(
       'pend-plain@test.invalid',
       (select id from public.technicians where slug = 'pend-grant')) $$,
  'the owner grant links a record that was waiting on that email');
reset role;
select is((select pending_email from public.technicians where slug = 'pend-grant'),
  null, 'the owner grant clears the pending email');

insert into public.technicians
  (name, slug, phone, specialties, service_areas, pending_email) values
  ('Admin Pending', 'pend-admin-pending', '01012345674', array['Dishes'], array['Cairo'],
   'pend-manager2@test.invalid');
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000e1", "role": "authenticated"}';
select lives_ok(
  $$ select * from public.grant_admin_by_email('pend-manager2@test.invalid') $$,
  'the owner re-grants a manager whose email was pending');
reset role;
select is((select pending_email from public.technicians where slug = 'pend-admin-pending'),
  null, 'granting admin supersedes the pending technician claim');

select * from finish();
rollback;
