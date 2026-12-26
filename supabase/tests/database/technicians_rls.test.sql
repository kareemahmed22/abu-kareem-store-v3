-- pgTAP tests for public.technicians (Phase 05A). Everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(89);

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

insert into public.technicians
  (id, name, slug, phone, whatsapp, specialties, service_areas, is_published, is_active, sort_order) values
  ('00000000-0000-4000-8000-000000000b01', 'Published tech', 'pgtap-published', '01012345678', '01112345678',
     array['Receivers'], array['Cairo'], true, true, 2),
  ('00000000-0000-4000-8000-000000000b02', 'Draft tech', 'pgtap-draft', '01012345679', null,
     array['Dishes'], array['Giza'], false, true, 1),
  ('00000000-0000-4000-8000-000000000b03', 'Inactive tech', 'pgtap-inactive', '01212345678', null,
     array['Dishes'], array['Giza'], true, false, 3);

-- Structure and privileges --------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.technicians'::regclass),
  'RLS is enabled on technicians');
select is((select count(*)::int from public.technicians where slug not like 'pgtap-%'),
  0, 'the migration adds no sample technicians');
select ok(has_any_column_privilege('anon', 'public.technicians', 'select'),
  'anon: may read the public columns (RLS picks the rows; profile_id stays private)');
select ok(not has_table_privilege('anon', 'public.technicians', 'insert, update, delete'),
  'anon: no writes');
select ok(not has_table_privilege('authenticated', 'public.technicians', 'truncate, references, trigger'),
  'authenticated: no truncate, references or trigger');
select ok(not (
  has_column_privilege('authenticated', 'public.technicians', 'id', 'insert, update')
  or has_column_privilege('authenticated', 'public.technicians', 'created_at', 'insert, update')
  or has_column_privilege('authenticated', 'public.technicians', 'updated_at', 'insert, update')),
  'authenticated: id and timestamps are server-controlled');
select is((select count(*)::int from pg_policies where tablename = 'technicians'), 4,
  'exactly four policies exist (public, admin, technician self read, technician self update)');
select is((select is_published from public.technicians where slug = 'pgtap-published'), true,
  'a published fixture exists');

-- Constraints (as the table owner) -------------------------------------------
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Dup', 'pgtap-published', '01012345670', array['a'], array['b']) $$,
  '23505', null, 'a duplicate slug is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Bad slug', 'Bad Slug', '01012345670', array['a'], array['b']) $$,
  '23514', null, 'a slug with capitals or spaces is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Bad slug', 'bad--slug', '01012345670', array['a'], array['b']) $$,
  '23514', null, 'a slug with a double dash is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Bad slug', repeat('a', 81), '01012345670', array['a'], array['b']) $$,
  '23514', null, 'a slug over 80 characters is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('   ', 'pgtap-blank-name', '01012345670', array['a'], array['b']) $$,
  '23514', null, 'a blank name is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values (' padded', 'pgtap-padded-name', '01012345670', array['a'], array['b']) $$,
  '23514', null, 'a name with leading spaces is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values (repeat('x', 101), 'pgtap-long-name', '01012345670', array['a'], array['b']) $$,
  '23514', null, 'a name over 100 characters is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Phone', 'pgtap-phone-1', '0101234567', array['a'], array['b']) $$,
  '23514', null, 'a 10-digit phone is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Phone', 'pgtap-phone-2', '01312345678', array['a'], array['b']) $$,
  '23514', null, 'a phone with an unknown operator prefix is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Phone', 'pgtap-phone-3', '+201012345678', array['a'], array['b']) $$,
  '23514', null, 'a phone in international form is rejected (the app normalises first)');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Phone', 'pgtap-phone-4', '01012345678 ', array['a'], array['b']) $$,
  '23514', null, 'a phone with a trailing space is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Phone', 'pgtap-phone-5', null, array['a'], array['b']) $$,
  '23502', null, 'a missing phone is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, whatsapp, specialties, service_areas)
     values ('Wa', 'pgtap-wa-1', '01012345670', '12345', array['a'], array['b']) $$,
  '23514', null, 'a malformed WhatsApp number is rejected');
select lives_ok(
  $$ insert into public.technicians (name, slug, phone, whatsapp, specialties, service_areas)
     values ('Wa', 'pgtap-wa-ok', '01012345670', null, array['a'], array['b']) $$,
  'a missing WhatsApp number is accepted');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, description, specialties, service_areas)
     values ('Desc', 'pgtap-desc-1', '01012345670', '', array['a'], array['b']) $$,
  '23514', null, 'an empty description is rejected (use null)');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, description, specialties, service_areas)
     values ('Desc', 'pgtap-desc-2', '01012345670', repeat('d', 1001), array['a'], array['b']) $$,
  '23514', null, 'a description over 1000 characters is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Tags', 'pgtap-tags-1', '01012345670', array[]::text[], array['b']) $$,
  '23514', null, 'no specialties is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Tags', 'pgtap-tags-2', '01012345670', array['a'], array[]::text[]) $$,
  '23514', null, 'no service areas is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Tags', 'pgtap-tags-3', '01012345670', array['a', null], array['b']) $$,
  '23514', null, 'a null specialty is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Tags', 'pgtap-tags-4', '01012345670', array['a', ''], array['b']) $$,
  '23514', null, 'an empty specialty is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Tags', 'pgtap-tags-5', '01012345670', array['a', ' b'], array['b']) $$,
  '23514', null, 'a specialty with a leading space is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Tags', 'pgtap-tags-6', '01012345670', array['a'], array['b ']) $$,
  '23514', null, 'a service area with a trailing space is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Tags', 'pgtap-tags-7', '01012345670', array['a'], array[repeat('z', 61)]) $$,
  '23514', null, 'a 61-character item is rejected');
select lives_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Tags', 'pgtap-tags-60', '01012345670', array[repeat('z', 60)], array['b']) $$,
  'a 60-character item is accepted');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Tags', 'pgtap-tags-8', '01012345670', array['a', E'b\tc'], array['b']) $$,
  '23514', null, 'an item with a control character is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Tags', 'pgtap-tags-9', '01012345670', array['a', E'b\x1fc'], array['b']) $$,
  '23514', null, 'an item that contains the join separator is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Tags', 'pgtap-tags-10', '01012345670', array['1','2','3','4','5','6','7','8','9','10','11'], array['b']) $$,
  '23514', null, 'eleven specialties is rejected');
select lives_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Tags', 'pgtap-tags-ten', '01012345670', array['1','2','3','4','5','6','7','8','9','10'], array['استقبال القنوات', 'الجيزة']) $$,
  'ten items, and Arabic items with inner spaces, are accepted');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas, sort_order)
     values ('Order', 'pgtap-order-1', '01012345670', array['a'], array['b'], -1) $$,
  '23514', null, 'a negative sort order is rejected');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas, sort_order)
     values ('Order', 'pgtap-order-2', '01012345670', array['a'], array['b'], 10000) $$,
  '23514', null, 'a sort order over 9999 is rejected');
select is(
  (select (is_published, is_active, sort_order)::text from public.technicians where slug = 'pgtap-wa-ok'),
  '(f,t,0)', 'a new technician is a draft, active, at order 0');
delete from public.technicians where slug like 'pgtap-%' and slug not in ('pgtap-published', 'pgtap-draft', 'pgtap-inactive');

-- updated_at trigger ------------------------------------------------------------
update public.technicians set created_at = now() - interval '1 day', updated_at = now() - interval '1 day'
  where slug = 'pgtap-draft';
update public.technicians set name = 'Draft tech renamed' where slug = 'pgtap-draft';
select ok((select updated_at > now() - interval '1 minute' from public.technicians where slug = 'pgtap-draft'),
  'updated_at moves on update');
update public.technicians set name = 'Draft tech' where slug = 'pgtap-draft';

-- Visitor (anon) ------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';

select is((select array_agg(slug order by slug) from public.technicians where slug like 'pgtap-%'),
  array['pgtap-published'], 'a visitor sees only the published, active technician');
select is((select phone from public.technicians where slug = 'pgtap-published'), '01012345678',
  'a visitor reads the published technician''s phone');
select is((select count(*)::int from public.technicians where slug = 'pgtap-draft'), 0,
  'a visitor cannot read a draft by slug');
select is((select count(*)::int from public.technicians where slug = 'pgtap-inactive'), 0,
  'a visitor cannot read a deactivated technician by slug');
select is((select count(*)::int from public.technicians where not is_published), 0,
  'filtering for drafts shows a visitor nothing');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('x', 'pgtap-anon', '01012345670', array['a'], array['b']) $$,
  '42501', null, 'a visitor cannot insert');
select throws_ok($$ update public.technicians set name = 'x' $$, '42501', null, 'a visitor cannot update');
select throws_ok($$ delete from public.technicians $$, '42501', null, 'a visitor cannot delete');

-- Customer, with forged role claims -------------------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated", "user_metadata": {"role": "admin"}, "app_metadata": {"role": "admin"}}';

select ok(not (select private.is_active_admin()),
  'a customer is not an admin, whatever the signup metadata and token claim');
select is((select array_agg(slug order by slug) from public.technicians where slug like 'pgtap-%'),
  array['pgtap-published'], 'a customer sees only the published, active technician');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('x', 'pgtap-customer', '01012345670', array['a'], array['b']) $$,
  '42501', null, 'a customer cannot insert');
select lives_ok($$ update public.technicians set name = 'hacked' $$, 'a customer update matches no rows');
select lives_ok($$ delete from public.technicians $$, 'a customer delete matches no rows');
select lives_ok($$ update public.technicians set is_published = true $$,
  'a customer publishing attempt matches no rows');

-- Staff and technician roles ----------------------------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000f1", "role": "authenticated"}';
select is((select array_agg(slug order by slug) from public.technicians where slug like 'pgtap-%'),
  array['pgtap-published'], 'staff see only the published, active technician');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('x', 'pgtap-staff', '01012345670', array['a'], array['b']) $$,
  '42501', null, 'staff cannot insert');
select lives_ok($$ update public.technicians set name = 'hacked' $$, 'a staff update matches no rows');
select lives_ok($$ delete from public.technicians $$, 'a staff delete matches no rows');

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000e1", "role": "authenticated"}';
select is((select array_agg(slug order by slug) from public.technicians where slug like 'pgtap-%'),
  array['pgtap-published'], 'a technician account sees only the published, active technician');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('x', 'pgtap-tech', '01012345670', array['a'], array['b']) $$,
  '42501', null, 'a technician account cannot insert');
select lives_ok($$ update public.technicians set name = 'hacked' $$, 'a technician update matches no rows');
select lives_ok($$ delete from public.technicians $$, 'a technician delete matches no rows');

-- Signed in, but no profile row: not an admin --------------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000ff", "role": "authenticated", "app_metadata": {"role": "admin"}}';
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('x', 'pgtap-noprofile', '01012345670', array['a'], array['b']) $$,
  '42501', null, 'a user with no profile cannot insert, even with an admin claim');

-- Deactivated admin ---------------------------------------------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000a2", "role": "authenticated"}';
select ok(not (select private.is_active_admin()), 'a deactivated admin is not an active admin');
select is((select array_agg(slug order by slug) from public.technicians where slug like 'pgtap-%'),
  array['pgtap-published'], 'a deactivated admin sees only the published, active technician');
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('x', 'pgtap-off', '01012345670', array['a'], array['b']) $$,
  '42501', null, 'a deactivated admin cannot insert');
select lives_ok($$ update public.technicians set name = 'hacked' $$, 'a deactivated admin update matches no rows');
select lives_ok($$ delete from public.technicians $$, 'a deactivated admin delete matches no rows');

-- Active admin ---------------------------------------------------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000a1", "role": "authenticated"}';
select ok((select private.is_active_admin()), 'the active admin is recognised from the profile');
select is((select array_agg(slug order by slug) from public.technicians where slug like 'pgtap-%'),
  array['pgtap-draft', 'pgtap-inactive', 'pgtap-published'], 'the admin sees every technician');
select lives_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('Admin made', 'pgtap-admin-made', '01512345678',
             array['Installation'], array['Alexandria']) $$,
  'the admin inserts a technician');
select is((select (is_published, is_active)::text from public.technicians where slug = 'pgtap-admin-made'),
  '(f,t)', 'the admin''s new technician is a draft');
select lives_ok($$ update public.technicians set is_published = true where slug = 'pgtap-admin-made' $$,
  'the admin publishes it');
select lives_ok($$ update public.technicians set is_active = false where slug = 'pgtap-admin-made' $$,
  'the admin deactivates it');
select lives_ok($$ update public.technicians set sort_order = 5, name = 'Renamed' where slug = 'pgtap-admin-made' $$,
  'the admin edits it');
select throws_ok($$ update public.technicians set slug = 'pgtap-published' where slug = 'pgtap-admin-made' $$,
  '23505', null, 'the admin cannot reuse another technician''s slug');
select throws_ok($$ update public.technicians set id = gen_random_uuid() where slug = 'pgtap-admin-made' $$,
  '42501', null, 'the admin cannot change the id');
select throws_ok($$ update public.technicians set created_at = now() where slug = 'pgtap-admin-made' $$,
  '42501', null, 'the admin cannot change created_at');
select lives_ok($$ delete from public.technicians where slug = 'pgtap-admin-made' $$, 'the admin deletes it');
select is((select count(*)::int from public.technicians where slug = 'pgtap-admin-made'), 0,
  'it is gone');

-- A visitor sees a change at once -----------------------------------------------------------------
select lives_ok($$ update public.technicians set is_published = true where slug = 'pgtap-draft' $$,
  'the admin publishes the draft');
reset role;
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select is((select array_agg(slug order by slug) from public.technicians where slug like 'pgtap-%'),
  array['pgtap-draft', 'pgtap-published'], 'a visitor sees the newly published technician at once');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000a1", "role": "authenticated"}';
select lives_ok($$ update public.technicians set is_active = false where slug = 'pgtap-draft' $$,
  'the admin deactivates it');
reset role;
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select is((select array_agg(slug order by slug) from public.technicians where slug like 'pgtap-%'),
  array['pgtap-published'], 'a visitor stops seeing a deactivated technician at once');

-- RLS alone holds even if the grants were widened by mistake ---------------------------------------
reset role;
grant insert, update, delete on table public.technicians to anon;
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok(
  $$ insert into public.technicians (name, slug, phone, specialties, service_areas)
     values ('x', 'pgtap-wide', '01012345670', array['a'], array['b']) $$,
  '42501', null, 'RLS stops a visitor insert even with a widened grant');
select lives_ok($$ update public.technicians set name = 'hacked' $$, 'RLS leaves a visitor no rows to update');
select lives_ok($$ delete from public.technicians $$, 'RLS leaves a visitor no rows to delete');
reset role;
select is((select count(*)::int from public.technicians where slug in ('pgtap-published', 'pgtap-draft', 'pgtap-inactive')),
  3, 'nobody deleted a technician through the loosened grants');
select is((select name from public.technicians where slug = 'pgtap-published'), 'Published tech',
  'nobody renamed a technician through the loosened grants');

select * from finish();
rollback;
