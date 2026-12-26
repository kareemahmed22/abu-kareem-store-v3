-- pgTAP tests for back-in-stock alerts (20261226170000). Everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(15);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a2', 'alerts-admin@test.invalid', '{}'),
  ('00000000-0000-4000-8000-0000000000c2', 'alerts-customer@test.invalid', '{}');

update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-0000000000a2';

insert into public.products (id, category_id, name, slug, availability_status, is_published)
select '00000000-0000-4000-8000-0000000000d1', id, 'Published', 'alerts-published',
       'out_of_stock', true
from public.categories where slug = 'receivers';
insert into public.products (id, category_id, name, slug, availability_status, is_published)
select '00000000-0000-4000-8000-0000000000d2', id, 'Draft', 'alerts-draft',
       'out_of_stock', false
from public.categories where slug = 'receivers';

-- A visitor may ask to be notified about a published product...
set local role anon;
select lives_ok(
  $$ insert into public.stock_alerts (product_id, email, phone)
     values ('00000000-0000-4000-8000-0000000000d1', 'a@test.invalid', '01012345678') $$,
  'anon: inserts an alert for a published product');
-- ...but never read anyone's contact details back.
select throws_ok(
  $$ select count(*) from public.stock_alerts $$,
  '42501', null, 'anon: cannot read stock alerts');
-- A draft product takes no requests.
select throws_ok(
  $$ insert into public.stock_alerts (product_id, email)
     values ('00000000-0000-4000-8000-0000000000d2', 'b@test.invalid') $$,
  '42501', null, 'anon: cannot alert on a draft product');
-- The same pending email cannot ask twice for the same product.
select throws_ok(
  $$ insert into public.stock_alerts (product_id, email)
     values ('00000000-0000-4000-8000-0000000000d1', 'a@test.invalid') $$,
  '23505', null, 'anon: duplicate pending alert is rejected');
-- Only Egyptian mobiles in stored form, when a phone is given at all.
select throws_ok(
  $$ insert into public.stock_alerts (product_id, email, phone)
     values ('00000000-0000-4000-8000-0000000000d1', 'c@test.invalid', '12345') $$,
  '23514', null, 'anon: non-Egyptian phone is rejected');
-- Email is required and must look like one.
select throws_ok(
  $$ insert into public.stock_alerts (product_id, email)
     values ('00000000-0000-4000-8000-0000000000d1', 'not-an-email') $$,
  '23514', null, 'anon: invalid email is rejected');
reset role;

-- A signed-in customer is no better than a visitor.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-0000000000c2","role":"authenticated"}', true);
select is((select count(*)::int from public.stock_alerts), 0,
  'customer: reads no stock alerts');
select lives_ok(
  $$ insert into public.stock_alerts (product_id, email)
     values ('00000000-0000-4000-8000-0000000000d1', 'd@test.invalid') $$,
  'customer: inserts an alert for a published product');
reset role;

-- The admin reads, marks notified, and deletes.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
select is((select count(*)::int from public.stock_alerts), 2,
  'admin: reads all stock alerts');
select lives_ok(
  $$ update public.stock_alerts set notified_at = now() where email = 'a@test.invalid' $$,
  'admin: marks an alert notified');
select is(
  (select count(*)::int from public.stock_alerts where notified_at is not null), 1,
  'admin: the notified mark stuck');
select lives_ok(
  $$ delete from public.stock_alerts where email = 'd@test.invalid' $$,
  'admin: deletes an alert');
reset role;

-- After notification the same email may ask again.
set local role anon;
select lives_ok(
  $$ insert into public.stock_alerts (product_id, email)
     values ('00000000-0000-4000-8000-0000000000d1', 'a@test.invalid') $$,
  'anon: may ask again after being notified');
reset role;

select ok(not has_table_privilege('anon', 'public.stock_alerts', 'select'),
  'anon: no select privilege on stock alerts');
select ok(has_column_privilege('anon', 'public.stock_alerts', 'email', 'insert'),
  'anon: may insert email (RLS limits it to published products)');

select * from finish();
rollback;
