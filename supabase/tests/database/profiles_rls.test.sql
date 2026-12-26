-- pgTAP tests for public.profiles. Everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(47);

-- Fixtures ------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-00000000000a', 'a@test.invalid',
     '{"full_name": "  User A  ", "role": "admin", "is_active": false}'),
  ('00000000-0000-4000-8000-00000000000b', 'b@test.invalid', '{}'),
  ('00000000-0000-4000-8000-0000000000ad', 'admin@test.invalid', '{}'),
  ('00000000-0000-4000-8000-0000000000f0', 'staff@test.invalid', '{}'),
  ('00000000-0000-4000-8000-0000000000e0', 'tech@test.invalid', '{}'),
  ('00000000-0000-4000-8000-0000000000d0', 'off@test.invalid', '{}');

-- New-user trigger ----------------------------------------------------------
select is((select count(*)::int from public.profiles where id::text like '00000000-0000-4000-8000-%'),
  6, 'every new auth user gets a profile');
select is((select role::text from public.profiles where id = '00000000-0000-4000-8000-00000000000a'),
  'customer', 'role from signup metadata is ignored');
select ok((select is_active from public.profiles where id = '00000000-0000-4000-8000-00000000000a'),
  'is_active from signup metadata is ignored');
select is((select full_name from public.profiles where id = '00000000-0000-4000-8000-00000000000a'),
  'User A', 'full name is trimmed');

update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-0000000000ad';
update public.profiles set role = 'staff' where id = '00000000-0000-4000-8000-0000000000f0';
update public.profiles set role = 'technician' where id = '00000000-0000-4000-8000-0000000000e0';
update public.profiles set role = 'admin', is_active = false
  where id = '00000000-0000-4000-8000-0000000000d0';

-- Structure and privileges --------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.profiles'::regclass),
  'RLS is enabled');
select ok(not has_table_privilege('anon', 'public.profiles', 'select'), 'anon: no select');
select ok(not has_table_privilege('anon', 'public.profiles', 'insert, update, delete'), 'anon: no writes');
select ok(not has_table_privilege('authenticated', 'public.profiles', 'insert'), 'authenticated: no insert');
select ok(not has_table_privilege('authenticated', 'public.profiles', 'delete'), 'authenticated: no delete');
select ok(not has_table_privilege('authenticated', 'public.profiles', 'truncate'), 'authenticated: no truncate');
select ok(has_column_privilege('authenticated', 'public.profiles', 'full_name', 'update'),
  'authenticated: may update full_name');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'role', 'update'),
  'authenticated: may not update role');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'is_active', 'update'),
  'authenticated: may not update is_active');
select ok(not has_function_privilege('anon', 'private.is_active_admin()', 'execute'),
  'anon: cannot execute the admin helper');
select ok(not has_schema_privilege('anon', 'private', 'usage'), 'anon: no access to private schema');
select ok(not has_function_privilege('authenticated', 'private.handle_new_user()', 'execute'),
  'authenticated: cannot execute the new-user function');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prosecdef
     and not coalesce(p.proconfig, '{}') && array['search_path=""']
     and p.proname in ('is_active_admin', 'handle_new_user')),
  0, 'security definer functions pin an empty search_path');

-- Anonymous -----------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';

select throws_ok('select * from public.profiles', '42501', null, 'anon cannot read profiles');
select throws_ok($$ update public.profiles set full_name = 'x' $$, '42501', null,
  'anon cannot update profiles');
select throws_ok($$ insert into public.profiles (id) values (gen_random_uuid()) $$, '42501', null,
  'anon cannot insert profiles');

-- User A (customer) ---------------------------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

select results_eq('select id from public.profiles',
  $$ values ('00000000-0000-4000-8000-00000000000a'::uuid) $$,
  'user A sees only their own profile');
select is_empty($$ select 1 from public.profiles where id = '00000000-0000-4000-8000-00000000000b' $$,
  'user A cannot read user B');
select lives_ok(
  $$ update public.profiles set full_name = 'Renamed A' where id = '00000000-0000-4000-8000-00000000000a' $$,
  'user A can update their name');
select lives_ok(
  $$ update public.profiles set full_name = 'hijacked' where id = '00000000-0000-4000-8000-00000000000b' $$,
  'updating user B matches no rows');
select throws_ok(
  $$ update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-00000000000a' $$,
  '42501', null, 'user A cannot promote themselves to admin');
select throws_ok(
  $$ update public.profiles set is_active = true where id = '00000000-0000-4000-8000-00000000000a' $$,
  '42501', null, 'user A cannot change is_active');
select throws_ok(
  $$ insert into public.profiles (id, role) values ('00000000-0000-4000-8000-00000000000a', 'admin')
     on conflict (id) do update set role = excluded.role $$,
  '42501', null, 'upsert cannot be used to change the role');
select throws_ok($$ delete from public.profiles $$, '42501', null, 'user A cannot delete');
select throws_ok(
  $$ update public.profiles set full_name = '   ' where id = '00000000-0000-4000-8000-00000000000a' $$,
  '23514', null, 'blank names are rejected');
select ok(not (select private.is_active_admin()), 'customer is not an admin');

reset role;
select is((select full_name from public.profiles where id = '00000000-0000-4000-8000-00000000000a'),
  'Renamed A', 'own name was saved');
select is((select full_name from public.profiles where id = '00000000-0000-4000-8000-00000000000b'),
  null, 'user B was not modified');

-- Admin ---------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}';

select ok((select private.is_active_admin()), 'active admin is recognised');
select is((select count(*)::int from public.profiles where id::text like '00000000-0000-4000-8000-%'),
  6, 'admin can read all profiles');
select lives_ok(
  $$ update public.profiles set full_name = 'by admin' where id = '00000000-0000-4000-8000-00000000000b' $$,
  'admin update of another user matches no rows');
select throws_ok(
  $$ update public.profiles set role = 'staff' where id = '00000000-0000-4000-8000-00000000000b' $$,
  '42501', null, 'admin cannot change roles through the API in this phase');

reset role;
select is((select full_name from public.profiles where id = '00000000-0000-4000-8000-00000000000b'),
  null, 'admin did not modify user B');

-- Staff and technician ------------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000f0", "role": "authenticated"}';
select is((select count(*)::int from public.profiles), 1, 'staff sees only their own profile');
select ok(not (select private.is_active_admin()), 'staff is not an admin');

set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000e0", "role": "authenticated"}';
select is((select count(*)::int from public.profiles), 1, 'technician sees only their own profile');
select ok(not (select private.is_active_admin()), 'technician is not an admin');

-- Forged role claim in user metadata changes nothing.
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000e0", "role": "authenticated", "user_metadata": {"role": "admin"}, "app_metadata": {"role": "admin"}}';
select is((select count(*)::int from public.profiles), 1, 'role claims in the token are not trusted');

-- Inactive admin ------------------------------------------------------------
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000d0", "role": "authenticated"}';
select is((select count(*)::int from public.profiles), 1, 'inactive admin sees only their own row');
select lives_ok($$ update public.profiles set full_name = 'inactive edit' $$,
  'inactive update matches no rows');

-- Privilege trigger still holds if grants are loosened by mistake -------------
reset role;
select is((select full_name from public.profiles where id = '00000000-0000-4000-8000-0000000000d0'),
  null, 'inactive user could not edit their profile');
grant update on table public.profiles to authenticated;
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
select throws_ok(
  $$ update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-00000000000a' $$,
  '42501', 'profile privilege columns cannot be changed',
  'trigger blocks promotion even with a table-wide grant');

-- Cascade -------------------------------------------------------------------
reset role;
delete from auth.users where id = '00000000-0000-4000-8000-00000000000b';
select is_empty($$ select 1 from public.profiles where id = '00000000-0000-4000-8000-00000000000b' $$,
  'deleting the auth user removes the profile');

select * from finish();
rollback;
