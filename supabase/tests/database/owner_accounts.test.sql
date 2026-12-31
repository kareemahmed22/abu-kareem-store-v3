-- pgTAP tests for the owner role and account RPCs. Everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(32);

-- Fixtures ------------------------------------------------------------------
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000c1', 'owner@test.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-0000000000c2', 'admin@test.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-0000000000c3', 'target@test.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-0000000000c4', 'unconfirmed@test.invalid', null, '{}');

update public.profiles set role = 'owner'
  where id = '00000000-0000-4000-8000-0000000000c1';
update public.profiles set role = 'admin'
  where id = '00000000-0000-4000-8000-0000000000c2';

-- Structure -----------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.list_accounts()', 'execute'),
  'anon: cannot list accounts');
select ok(not has_function_privilege('anon', 'public.grant_admin_by_email(text)', 'execute'),
  'anon: cannot grant admin');
select ok(
  not has_function_privilege(
    'anon', 'public.set_account_access(uuid, public.app_role, boolean)', 'execute'),
  'anon: cannot set account access');
select ok(has_function_privilege('authenticated', 'public.list_accounts()', 'execute'),
  'authenticated: may call the guarded RPC');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prosecdef
     and not coalesce(p.proconfig, '{}') && array['search_path=""']
     and p.proname in ('is_active_admin', 'is_active_owner', 'list_accounts',
                       'grant_admin_by_email', 'set_account_access')),
  0, 'security definer functions pin an empty search_path');

-- Owner ---------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}';

select ok((select private.is_active_owner()), 'active owner is recognised');
select ok((select private.is_active_admin()), 'owner inherits admin recognition');
select is((select count(*)::int from public.list_accounts()), 4,
  'owner lists every account');
select is((select role::text from public.list_accounts() limit 1), 'owner',
  'owner is listed first');
select is(
  (select email from public.list_accounts()
   where id = '00000000-0000-4000-8000-0000000000c3'),
  'target@test.invalid', 'list includes the email from auth.users');

select lives_ok(
  $$ select * from public.grant_admin_by_email(' Target@Test.Invalid ') $$,
  'owner grants admin by email');
reset role;
select is((select role::text from public.profiles
           where id = '00000000-0000-4000-8000-0000000000c3'),
  'admin', 'granted account became admin');
select ok((select is_active from public.profiles
           where id = '00000000-0000-4000-8000-0000000000c3'),
  'granted account is active');

set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}';

select throws_ok(
  $$ select * from public.grant_admin_by_email('nobody@test.invalid') $$,
  'P0002', 'account_not_found', 'unknown email is refused');
select throws_ok(
  $$ select * from public.grant_admin_by_email('unconfirmed@test.invalid') $$,
  '42501', 'email_not_confirmed', 'unconfirmed account is refused distinctly');
select throws_ok(
  $$ select * from public.grant_admin_by_email('owner@test.invalid') $$,
  '42501', 'cannot_modify_self', 'owner cannot grant themselves');

select lives_ok(
  $$ select * from public.set_account_access(
       '00000000-0000-4000-8000-0000000000c3', 'admin', false) $$,
  'owner deactivates an admin');
select throws_ok(
  $$ select * from public.grant_admin_by_email('target@test.invalid') $$,
  '42501', 'account_inactive', 'granting a deactivated account is refused, not reactivated');
select lives_ok(
  $$ select * from public.set_account_access(
       '00000000-0000-4000-8000-0000000000c3', 'customer', true) $$,
  'owner revokes admin back to customer');
select throws_ok(
  $$ select * from public.set_account_access(
       '00000000-0000-4000-8000-0000000000c1', 'customer', false) $$,
  '42501', 'cannot_modify_self', 'owner cannot demote or deactivate themselves');
select throws_ok(
  $$ select * from public.set_account_access(
       '00000000-0000-4000-8000-0000000000c2', 'owner', true) $$,
  '42501', 'owner_role_sql_only', 'owner role is never granted through the RPC');
select throws_ok(
  $$ select * from public.set_account_access(
       '00000000-0000-4000-8000-0000000000c2', 'staff', true) $$,
  '42501', 'role_not_manageable', 'staff is not manageable from the app');
select throws_ok(
  $$ select * from public.set_account_access(
       '00000000-0000-4000-8000-0000000000ff', 'admin', true) $$,
  'P0002', 'account_not_found', 'unknown account is refused');
select throws_ok(
  $$ update public.profiles set role = 'customer'
     where id = '00000000-0000-4000-8000-0000000000c2' $$,
  '42501', null, 'owner still cannot change roles directly through the API');

-- Admin is not an owner -------------------------------------------------------
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000c2", "role": "authenticated"}';

select ok(not (select private.is_active_owner()), 'admin is not an owner');
select ok((select private.is_active_admin()), 'admin is still an admin');
select throws_ok('select * from public.list_accounts()',
  '42501', 'owner_required', 'admin cannot list accounts');
select throws_ok(
  $$ select * from public.grant_admin_by_email('target@test.invalid') $$,
  '42501', 'owner_required', 'admin cannot grant admin');
select throws_ok(
  $$ select * from public.set_account_access(
       '00000000-0000-4000-8000-0000000000c3', 'admin', true) $$,
  '42501', 'owner_required', 'admin cannot set account access');

-- Inactive owner --------------------------------------------------------------
reset role;
update public.profiles set is_active = false
  where id = '00000000-0000-4000-8000-0000000000c1';
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}';

select ok(not (select private.is_active_owner()), 'inactive owner is not recognised');
select throws_ok('select * from public.list_accounts()',
  '42501', 'owner_required', 'inactive owner cannot list accounts');

select * from finish();
rollback;
