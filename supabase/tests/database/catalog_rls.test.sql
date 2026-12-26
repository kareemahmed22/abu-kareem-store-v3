-- pgTAP tests for public.categories, public.products and public.product_images
-- (Phase 04A). Everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(141);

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

insert into public.products (id, category_id, name, slug, price, availability_status, is_published) values
  ('00000000-0000-4000-8000-0000000000d1',
     (select id from public.categories where slug = 'receivers'),
     'Published product', 'pgtap-published', 150000, 'in_stock', true),
  ('00000000-0000-4000-8000-0000000000d2',
     (select id from public.categories where slug = 'receivers'),
     'Draft product', 'pgtap-draft', 99900, 'in_stock', false),
  ('00000000-0000-4000-8000-0000000000d3',
     '00000000-0000-4000-8000-0000000000b1',
     'Product in a hidden category', 'pgtap-in-hidden-category', 5000, 'in_stock', true);

insert into public.product_images (id, product_id, storage_path, alt_text, display_order) values
  ('00000000-0000-4000-8000-0000000001a1', '00000000-0000-4000-8000-0000000000d1',
     'products/published/front.jpg', 'Front of the published product', 0),
  ('00000000-0000-4000-8000-0000000001a2', '00000000-0000-4000-8000-0000000000d2',
     'products/draft/front.jpg', 'Front of the draft product', 0),
  ('00000000-0000-4000-8000-0000000001a3', '00000000-0000-4000-8000-0000000000d3',
     'products/hidden/front.jpg', 'Front of the hidden-category product', 0);

-- Structure and privileges --------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.categories'::regclass),
  'RLS is enabled on categories');
select ok((select relrowsecurity from pg_class where oid = 'public.products'::regclass),
  'RLS is enabled on products');
select ok((select relrowsecurity from pg_class where oid = 'public.product_images'::regclass),
  'RLS is enabled on product_images');

select is(
  (select string_agg(slug, ',' order by display_order) from public.categories where slug <> 'pgtap-hidden'),
  'receivers,remotes,screens,dishes,accessories', 'the five fixed categories are seeded in order');
select is((select count(*)::int from public.categories where is_active and slug <> 'pgtap-hidden'),
  5, 'all seeded categories are active');
select is((select count(*)::int from public.products where slug not like 'pgtap-%'),
  0, 'the migration adds no sample products');
select is((select array_agg(enumlabel::text order by enumsortorder)
           from pg_enum where enumtypid = 'public.product_availability'::regtype),
  array['in_stock', 'out_of_stock', 'on_request'], 'availability values match the storefront types');

select ok(
  has_table_privilege('anon', 'public.categories', 'select')
  and has_table_privilege('anon', 'public.products', 'select')
  and has_table_privilege('anon', 'public.product_images', 'select'),
  'anon: may read the three tables (RLS picks the rows)');
select ok(not has_table_privilege('anon', 'public.categories', 'insert, update, delete'),
  'anon: no writes on categories');
select ok(not has_table_privilege('anon', 'public.products', 'insert, update, delete'),
  'anon: no writes on products');
select ok(not has_table_privilege('anon', 'public.product_images', 'insert, update, delete'),
  'anon: no writes on product_images');
select ok(not (
  has_table_privilege('authenticated', 'public.categories', 'truncate, references, trigger')
  or has_table_privilege('authenticated', 'public.products', 'truncate, references, trigger')
  or has_table_privilege('authenticated', 'public.product_images', 'truncate, references, trigger')),
  'authenticated: no truncate, references or trigger');
select ok(not (
  has_column_privilege('authenticated', 'public.products', 'id', 'insert, update')
  or has_column_privilege('authenticated', 'public.products', 'created_at', 'insert, update')
  or has_column_privilege('authenticated', 'public.products', 'updated_at', 'insert, update')),
  'authenticated: id and timestamps of products are server-controlled');
select ok(has_column_privilege('authenticated', 'public.products', 'price', 'update'),
  'authenticated: price is writable (RLS limits it to admins)');
select ok(not has_column_privilege('authenticated', 'public.product_images', 'product_id', 'update'),
  'authenticated: an image cannot be moved to another product');
select is((select count(*)::int from pg_policies
           where schemaname = 'public'
             and tablename in ('categories', 'products', 'product_images')
             and 'anon' = any (roles) and cmd <> 'SELECT'),
  0, 'no policy lets anon write');
select has_trigger('public', 'categories', 'categories_set_updated_at', 'categories keep updated_at');
select has_trigger('public', 'products', 'products_set_updated_at', 'products keep updated_at');

-- Constraints (checked as the table owner, so RLS is out of the picture) ------
select throws_ok(
  $$ insert into public.products (category_id, name, slug, price)
     values ((select id from public.categories where slug = 'remotes'), 'Negative', 'pgtap-negative', -1) $$,
  '23514', null, 'a negative price is rejected');
select throws_ok(
  $$ insert into public.products (category_id, name, slug)
     values ((select id from public.categories where slug = 'remotes'), 'Duplicate', 'pgtap-published') $$,
  '23505', null, 'a duplicate product slug is rejected');
select throws_ok(
  $$ insert into public.products (category_id, name, slug)
     values (gen_random_uuid(), 'Orphan', 'pgtap-orphan') $$,
  '23503', null, 'a product in a missing category is rejected');
select throws_ok(
  $$ insert into public.products (category_id, name, slug)
     values ((select id from public.categories where slug = 'remotes'), 'Bad slug', 'Bad Slug') $$,
  '23514', null, 'a malformed slug is rejected');
select throws_ok(
  $$ insert into public.products (category_id, name, slug)
     values ((select id from public.categories where slug = 'remotes'), ' padded ', 'pgtap-padded') $$,
  '23514', null, 'a name with surrounding spaces is rejected');
select throws_ok(
  $$ insert into public.products (category_id, name, slug, availability_status)
     values ((select id from public.categories where slug = 'remotes'), 'Sold', 'pgtap-sold', 'sold') $$,
  '22P02', null, 'an unknown availability status is rejected');
select lives_ok(
  $$ insert into public.products (category_id, name, slug, price)
     values ((select id from public.categories where slug = 'remotes'), 'Free', 'pgtap-zero', 0),
            ((select id from public.categories where slug = 'remotes'), 'No price', 'pgtap-no-price', null) $$,
  'a zero price and a missing price are both allowed');
select is((select price from public.products where slug = 'pgtap-zero'), 0, 'zero price is stored as 0');
select is((select is_published from public.products where slug = 'pgtap-no-price'), false,
  'a new product is a draft');
select is((select availability_status::text from public.products where slug = 'pgtap-no-price'),
  'on_request', 'a new product defaults to on request');
delete from public.products where slug in ('pgtap-zero', 'pgtap-no-price');

select throws_ok($$ delete from public.categories where slug = 'receivers' $$, '23503', null,
  'a category that has products cannot be deleted');
select throws_ok(
  $$ insert into public.categories (name, slug) values ('Dup', 'receivers') $$,
  '23505', null, 'a duplicate category slug is rejected');
select throws_ok(
  $$ insert into public.categories (name, slug, display_order) values ('Neg', 'pgtap-neg', -1) $$,
  '23514', null, 'a negative category order is rejected');

select throws_ok(
  $$ insert into public.product_images (product_id, storage_path, alt_text)
     values ('00000000-0000-4000-8000-0000000000d1', 'products/published/front.jpg', 'Again') $$,
  '23505', null, 'the same path twice for one product is rejected');
select throws_ok(
  $$ insert into public.product_images (product_id, storage_path, alt_text)
     values (gen_random_uuid(), 'products/x.jpg', 'Orphan image') $$,
  '23503', null, 'an image of a missing product is rejected');
select throws_ok(
  $$ insert into public.product_images (product_id, storage_path, alt_text)
     values ('00000000-0000-4000-8000-0000000000d1', 'products/../secret.jpg', 'Traversal') $$,
  '23514', null, 'a path with .. is rejected');
select throws_ok(
  $$ insert into public.product_images (product_id, storage_path, alt_text)
     values ('00000000-0000-4000-8000-0000000000d1', '/absolute.jpg', 'Absolute') $$,
  '23514', null, 'an absolute path is rejected');
select throws_ok(
  $$ insert into public.product_images (product_id, storage_path, alt_text)
     values ('00000000-0000-4000-8000-0000000000d1', 'a\b.jpg', 'Backslash') $$,
  '23514', null, 'a path with a backslash is rejected');
select throws_ok(
  $$ insert into public.product_images (product_id, storage_path, alt_text)
     values ('00000000-0000-4000-8000-0000000000d1', 'products/blank-alt.jpg', '  ') $$,
  '23514', null, 'a blank alt text is rejected');
select throws_ok(
  $$ insert into public.product_images (product_id, storage_path, alt_text, display_order)
     values ('00000000-0000-4000-8000-0000000000d1', 'products/neg.jpg', 'Negative order', -1) $$,
  '23514', null, 'a negative image order is rejected');

insert into public.products (id, category_id, name, slug)
  values ('00000000-0000-4000-8000-0000000000d4',
          (select id from public.categories where slug = 'remotes'), 'Throwaway', 'pgtap-throwaway');
insert into public.product_images (product_id, storage_path, alt_text)
  values ('00000000-0000-4000-8000-0000000000d4', 'products/throwaway/a.jpg', 'Throwaway');
delete from public.products where id = '00000000-0000-4000-8000-0000000000d4';
select is_empty(
  $$ select 1 from public.product_images where product_id = '00000000-0000-4000-8000-0000000000d4' $$,
  'deleting a product deletes its images');

-- Anonymous -----------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';

select is((select count(*)::int from public.categories), 5, 'anon sees only the five active categories');
select is_empty($$ select 1 from public.categories where slug = 'pgtap-hidden' $$,
  'anon cannot see an inactive category');
select is((select array_agg(slug order by slug) from public.products where slug like 'pgtap-%'),
  array['pgtap-published'], 'anon sees only the published product');
select is_empty($$ select 1 from public.products where id = '00000000-0000-4000-8000-0000000000d2' $$,
  'anon cannot read a draft by id');
select is_empty($$ select 1 from public.products where id = '00000000-0000-4000-8000-0000000000d3' $$,
  'anon cannot read a product whose category is inactive');
select is((select count(*)::int from public.product_images), 1,
  'anon sees the images of visible products only');

select throws_ok($$ insert into public.categories (name, slug) values ('x', 'pgtap-anon') $$,
  '42501', null, 'anon cannot insert a category');
select throws_ok($$ update public.categories set name = 'x' $$, '42501', null,
  'anon cannot update categories');
select throws_ok($$ delete from public.categories $$, '42501', null, 'anon cannot delete categories');
select throws_ok(
  $$ insert into public.products (category_id, name, slug)
     values ((select id from public.categories where slug = 'remotes'), 'x', 'pgtap-anon') $$,
  '42501', null, 'anon cannot insert a product');
select throws_ok($$ update public.products set name = 'x' $$, '42501', null,
  'anon cannot update products');
select throws_ok($$ delete from public.products $$, '42501', null, 'anon cannot delete products');
select throws_ok($$ update public.products set availability_status = 'out_of_stock' $$, '42501', null,
  'anon cannot change availability');
select throws_ok(
  $$ insert into public.product_images (product_id, storage_path, alt_text)
     values ('00000000-0000-4000-8000-0000000000d1', 'products/anon.jpg', 'x') $$,
  '42501', null, 'anon cannot insert an image');
select throws_ok($$ update public.product_images set alt_text = 'x' $$, '42501', null,
  'anon cannot update images');
select throws_ok($$ delete from public.product_images $$, '42501', null, 'anon cannot delete images');

-- Customer: the profile also carries forged role claims in its signup metadata ---
reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated", "user_metadata": {"role": "admin"}, "app_metadata": {"role": "admin"}}';

select ok(not (select private.is_active_admin()),
  'a customer is not an admin, whatever the signup metadata and token claim');
select is((select array_agg(slug order by slug) from public.products where slug like 'pgtap-%'),
  array['pgtap-published'], 'a customer sees only the published product');
select is((select count(*)::int from public.categories), 5, 'a customer sees only active categories');
select throws_ok(
  $$ insert into public.products (category_id, name, slug)
     values ((select id from public.categories where slug = 'remotes'), 'x', 'pgtap-customer') $$,
  '42501', null, 'a customer cannot insert a product');
select throws_ok($$ insert into public.categories (name, slug) values ('x', 'pgtap-customer') $$,
  '42501', null, 'a customer cannot insert a category');
select throws_ok(
  $$ insert into public.product_images (product_id, storage_path, alt_text)
     values ('00000000-0000-4000-8000-0000000000d1', 'products/customer.jpg', 'x') $$,
  '42501', null, 'a customer cannot insert an image');
select lives_ok($$ update public.products set name = 'hacked' $$,
  'a customer update matches no rows');
select lives_ok($$ delete from public.products $$, 'a customer delete matches no rows');
select lives_ok($$ update public.categories set name = 'hacked' $$,
  'a customer category update matches no rows');
select lives_ok($$ delete from public.product_images $$, 'a customer image delete matches no rows');
select lives_ok($$ update public.products set availability_status = 'out_of_stock' $$,
  'a customer availability update matches no rows');

reset role;
select is((select name from public.products where id = '00000000-0000-4000-8000-0000000000d1'),
  'Published product', 'the customer did not rename the product');
select is((select availability_status::text from public.products where id = '00000000-0000-4000-8000-0000000000d1'),
  'in_stock', 'the customer did not change availability');
select is((select count(*)::int from public.products where slug like 'pgtap-%'), 3,
  'the customer deleted no product');
select is((select count(*)::int from public.product_images), 3, 'the customer deleted no image');
select is((select count(*)::int from public.categories where name = 'hacked'), 0,
  'the customer renamed no category');

-- Staff and technician --------------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000f1", "role": "authenticated"}';
select ok(not (select private.is_active_admin()), 'staff is not an admin');
select is((select array_agg(slug order by slug) from public.products where slug like 'pgtap-%'),
  array['pgtap-published'], 'staff sees only the published product');
select throws_ok(
  $$ insert into public.products (category_id, name, slug)
     values ((select id from public.categories where slug = 'remotes'), 'x', 'pgtap-staff') $$,
  '42501', null, 'staff cannot insert a product');

set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000e1", "role": "authenticated"}';
select ok(not (select private.is_active_admin()), 'a technician is not an admin');
select throws_ok(
  $$ insert into public.products (category_id, name, slug)
     values ((select id from public.categories where slug = 'remotes'), 'x', 'pgtap-tech') $$,
  '42501', null, 'a technician cannot insert a product');

-- A forged role claim on a technician changes nothing.
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000e1", "role": "authenticated", "user_metadata": {"role": "admin"}, "app_metadata": {"role": "admin"}}';
select is((select count(*)::int from public.products where slug like 'pgtap-%'), 1,
  'role claims in the token do not reveal drafts');
select throws_ok(
  $$ insert into public.products (category_id, name, slug)
     values ((select id from public.categories where slug = 'remotes'), 'x', 'pgtap-forged') $$,
  '42501', null, 'role claims in the token do not allow writes');

-- A valid token for a user that has no profile.
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000ff", "role": "authenticated"}';
select throws_ok(
  $$ insert into public.products (category_id, name, slug)
     values ((select id from public.categories where slug = 'remotes'), 'x', 'pgtap-noprofile') $$,
  '42501', null, 'a user without a profile cannot write');

-- Inactive admin --------------------------------------------------------------
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000a2", "role": "authenticated"}';
select ok(not (select private.is_active_admin()), 'an inactive admin is not recognised');
select is((select array_agg(slug order by slug) from public.products where slug like 'pgtap-%'),
  array['pgtap-published'], 'an inactive admin sees only the published product');
select throws_ok(
  $$ insert into public.products (category_id, name, slug)
     values ((select id from public.categories where slug = 'remotes'), 'x', 'pgtap-inactive') $$,
  '42501', null, 'an inactive admin cannot insert a product');
select lives_ok($$ delete from public.products $$, 'an inactive admin delete matches no rows');
select lives_ok($$ update public.products set availability_status = 'out_of_stock' $$,
  'an inactive admin availability update matches no rows');

reset role;
select is((select count(*)::int from public.products where slug like 'pgtap-%'), 3,
  'the inactive admin deleted nothing');
select is((select availability_status::text from public.products where id = '00000000-0000-4000-8000-0000000000d1'),
  'in_stock', 'the inactive admin did not change availability');

-- Active admin ----------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000a1", "role": "authenticated"}';

select ok((select private.is_active_admin()), 'an active admin is recognised');
select is((select count(*)::int from public.products where slug like 'pgtap-%'), 3,
  'an admin sees drafts and products of inactive categories');
select is((select count(*)::int from public.categories), 6, 'an admin sees the inactive category');
select is((select count(*)::int from public.product_images), 3, 'an admin sees every image');

select lives_ok(
  $$ insert into public.products (category_id, name, slug)
     values ((select id from public.categories where slug = 'screens'), 'Admin product', 'pgtap-admin') $$,
  'an admin can insert a product');
select is((select is_published from public.products where slug = 'pgtap-admin'),
  false, 'the new product is a draft');
select lives_ok(
  $$ update public.products set name = 'Renamed by admin', price = 12345, availability_status = 'out_of_stock'
     where slug = 'pgtap-admin' $$,
  'an admin can update a product');
select is((select price from public.products where slug = 'pgtap-admin'),
  12345, 'the admin update was saved');

-- Phase 04D: changing availability changes nothing else.
select lives_ok(
  $$ update public.products set availability_status = 'out_of_stock' where slug = 'pgtap-published' $$,
  'an admin can mark a product unavailable');
select is((select availability_status::text from public.products where slug = 'pgtap-published'),
  'out_of_stock', 'the new availability was saved');
select is((select row(is_published, price)::text from public.products where slug = 'pgtap-published'),
  '(t,150000)', 'availability did not change publication or price');
select is((select count(*)::int from public.product_images
           where product_id = '00000000-0000-4000-8000-0000000000d1'),
  1, 'availability did not touch the pictures');
select lives_ok(
  $$ update public.products set availability_status = 'on_request' where slug = 'pgtap-published' $$,
  'an admin can set availability to on request');
select lives_ok(
  $$ update public.products set availability_status = 'in_stock' where slug = 'pgtap-published' $$,
  'an admin can set availability back to in stock');
select is((select availability_status::text from public.products where slug = 'pgtap-published'),
  'in_stock', 'the last availability was saved');
select throws_ok(
  $$ update public.products set availability_status = 'sold' where slug = 'pgtap-published' $$,
  '22P02', null, 'an admin cannot set an unknown availability');
select throws_ok(
  $$ update public.products set category_id = gen_random_uuid()
     where slug = 'pgtap-admin' $$,
  '23503', null, 'an admin cannot move a product to a missing category');
select throws_ok(
  $$ update public.products set price = -5 where slug = 'pgtap-admin' $$,
  '23514', null, 'an admin cannot set a negative price');
select throws_ok(
  $$ insert into public.products (category_id, name, slug, created_at)
     values ((select id from public.categories where slug = 'screens'), 'Dated', 'pgtap-dated', '2000-01-01') $$,
  '42501', null, 'an admin cannot set created_at');
select throws_ok(
  $$ update public.products set id = gen_random_uuid() where slug = 'pgtap-admin' $$,
  '42501', null, 'an admin cannot change a product id');
select throws_ok($$ truncate public.products $$, '42501', null, 'an admin cannot truncate');

select lives_ok(
  $$ insert into public.product_images (product_id, storage_path, alt_text, display_order)
     values ((select id from public.products where slug = 'pgtap-admin'), 'products/admin/front.jpg', 'Front of the admin product', 1) $$,
  'an admin can add an image');
select lives_ok(
  $$ update public.product_images set alt_text = 'New alt text'
     where storage_path = 'products/admin/front.jpg' $$,
  'an admin can edit an image');
select is((select alt_text from public.product_images where storage_path = 'products/admin/front.jpg'),
  'New alt text', 'the image edit was saved');
select throws_ok(
  $$ update public.product_images set product_id = '00000000-0000-4000-8000-0000000000d1'
     where storage_path = 'products/admin/front.jpg' $$,
  '42501', null, 'an admin cannot move an image to another product');
select lives_ok(
  $$ delete from public.product_images where storage_path = 'products/admin/front.jpg' $$,
  'an admin can delete an image');
select is((select count(*)::int from public.product_images
           where storage_path = 'products/admin/front.jpg'),
  0, 'the image is gone');

select lives_ok(
  $$ insert into public.product_images (product_id, storage_path, alt_text)
     values ((select id from public.products where slug = 'pgtap-admin'), 'products/admin/side.jpg', 'Side view') $$,
  'an admin can add another image');
select lives_ok($$ delete from public.products where slug = 'pgtap-admin' $$,
  'an admin can delete a product');
select is((select count(*)::int from public.product_images
           where storage_path = 'products/admin/side.jpg'),
  0, 'deleting the product removed its image');

select lives_ok($$ insert into public.categories (name, slug, display_order) values ('Extra', 'pgtap-extra', 50) $$,
  'an admin can add a category');
select lives_ok($$ update public.categories set description = 'Updated' where slug = 'pgtap-extra' $$,
  'an admin can update a category');
select throws_ok($$ delete from public.categories where slug = 'receivers' $$, '23503', null,
  'an admin cannot delete a category that still has products');

-- Publishing and hiding take effect for visitors straight away ----------------
select lives_ok($$ update public.products set is_published = true where slug = 'pgtap-draft' $$,
  'an admin can publish a draft');
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select is((select array_agg(slug order by slug) from public.products where slug like 'pgtap-%'),
  array['pgtap-draft', 'pgtap-published'], 'a published draft becomes public');
select is((select count(*)::int from public.product_images), 2, 'and so does its image');

reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000a1", "role": "authenticated"}';
select lives_ok($$ update public.categories set is_active = false where slug = 'receivers' $$,
  'an admin can deactivate a category');
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select is((select count(*)::int from public.products where slug like 'pgtap-%'), 0,
  'products of a deactivated category disappear');
select is_empty($$ select 1 from public.categories where slug = 'receivers' $$,
  'and so does the category');

-- A product may be published without a price (decision of 2026-12-15) ---------
-- The storefront shows "ask for the price"; the price column stays NULL until an
-- admin sets it, and then appears as soon as it is saved.
reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000a1", "role": "authenticated"}';
select lives_ok(
  $$ insert into public.products (category_id, name, slug)
     values ((select id from public.categories where slug = 'remotes'), 'Priceless product', 'pgtap-priceless') $$,
  'an admin can create a product without a price');
select is((select price from public.products where slug = 'pgtap-priceless'), null::integer,
  'the new product has no price');

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select is_empty($$ select 1 from public.products where slug = 'pgtap-priceless' $$,
  'a draft without a price is still hidden from visitors');

reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000a1", "role": "authenticated"}';
select lives_ok($$ update public.products set is_published = true where slug = 'pgtap-priceless' $$,
  'an admin can publish a product whose price is NULL');

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select is((select count(*)::int from public.products where slug = 'pgtap-priceless'), 1,
  'a visitor can read the published product without a price');
select is((select price from public.products where slug = 'pgtap-priceless'), null::integer,
  'and its price comes back as NULL');

reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000a1", "role": "authenticated"}';
select lives_ok($$ update public.products set price = 25000 where slug = 'pgtap-priceless' $$,
  'an admin can set the price later');

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select is((select price from public.products where slug = 'pgtap-priceless'), 25000,
  'the price shows to visitors as soon as it is set');

-- Row Level Security still holds if grants are loosened by mistake ------------
reset role;
update public.categories set is_active = true where slug = 'receivers';
grant insert, update, delete on table public.products to anon, authenticated;

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok(
  $$ insert into public.products (category_id, name, slug)
     values ((select id from public.categories where slug = 'remotes'), 'x', 'pgtap-anon2') $$,
  '42501', 'new row violates row-level security policy for table "products"',
  'RLS alone blocks an anon insert');
select lives_ok($$ update public.products set name = 'hacked' $$, 'RLS alone: anon update matches no rows');
select lives_ok($$ delete from public.products $$, 'RLS alone: anon delete matches no rows');

reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}';
select throws_ok(
  $$ insert into public.products (category_id, name, slug)
     values ((select id from public.categories where slug = 'remotes'), 'x', 'pgtap-customer2') $$,
  '42501', 'new row violates row-level security policy for table "products"',
  'RLS alone blocks a customer insert');
select lives_ok($$ update public.products set name = 'hacked' $$, 'RLS alone: customer update matches no rows');
select lives_ok($$ delete from public.products $$, 'RLS alone: customer delete matches no rows');

reset role;
select is((select count(*)::int from public.products where name = 'hacked'), 0,
  'nobody renamed a product through the loosened grants');
select is((select count(*)::int from public.products
           where id in ('00000000-0000-4000-8000-0000000000d1',
                        '00000000-0000-4000-8000-0000000000d2',
                        '00000000-0000-4000-8000-0000000000d3')),
  3, 'nobody deleted a product through the loosened grants');

select * from finish();
rollback;
