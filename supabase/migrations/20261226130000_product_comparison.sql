-- Product comparison data, editable from admin later.
-- NOT applied to the live database yet; apply in a maintenance session.
alter table public.products
  add column if not exists specs jsonb not null default '[]'::jsonb,
  add column if not exists pros text[] not null default '{}',
  add column if not exists cons text[] not null default '{}';

alter table public.products
  add constraint products_specs_is_array check (jsonb_typeof(specs) = 'array');
