-- Back-in-stock alerts: a visitor leaves an email (and optionally an Egyptian
-- mobile) for a product that is out of stock. When the admin marks the product
-- available again, the app emails everyone waiting automatically.
--
-- Privacy: emails and phone numbers are personal data. Visitors may only
-- INSERT a request for a published product; nobody reads the table through
-- the Data API except an active admin/owner (private.is_active_admin()
-- includes the owner). There is deliberately no public select policy, so
-- contact details can never be listed.

create table public.stock_alerts (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  -- Lowercase, trimmed. The automatic notification goes here.
  email text not null,
  -- Optional. Stored form only: Egyptian mobile, local 01xxxxxxxxx.
  phone text,
  created_at timestamptz not null default now(),
  notified_at timestamptz,
  constraint stock_alerts_email_check check (
    email = lower(btrim(email))
    and char_length(email) between 3 and 254
    and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  ),
  constraint stock_alerts_phone_check check (
    phone is null or phone ~ '^01[0125][0-9]{8}$'
  ),
  constraint stock_alerts_notified_check check (
    notified_at is null or notified_at >= created_at
  )
);

comment on table public.stock_alerts is
  'Back-in-stock requests: product + email (+ optional Egyptian mobile). Insert-only for visitors; admin/owner reads and manages.';

-- One pending request per email per product; after notification the same
-- email may ask again if the product runs out another time.
create unique index stock_alerts_pending_unique_idx
  on public.stock_alerts (product_id, email)
  where notified_at is null;

create index stock_alerts_created_at_idx on public.stock_alerts (created_at desc);
create index stock_alerts_product_idx on public.stock_alerts (product_id, created_at desc);

alter table public.stock_alerts enable row level security;

revoke all on table public.stock_alerts from public, anon, authenticated;

-- Visitors write a request and nothing else; column list keeps id, created_at
-- and notified_at server-controlled.
grant insert (product_id, email, phone) on table public.stock_alerts to anon, authenticated;
-- Admins read, mark notified, and delete; RLS below limits these to admins.
grant select, delete on table public.stock_alerts to authenticated;
grant update (notified_at) on table public.stock_alerts to authenticated;
grant select, insert, update, delete on table public.stock_alerts to service_role;

create policy stock_alerts_insert_public on public.stock_alerts
  for insert to anon, authenticated
  with check (
    notified_at is null
    and exists (
      select 1 from public.products p
      where p.id = product_id and p.is_published
    )
  );

create policy stock_alerts_admin_select on public.stock_alerts
  for select to authenticated
  using ((select private.is_active_admin()));

create policy stock_alerts_admin_update on public.stock_alerts
  for update to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy stock_alerts_admin_delete on public.stock_alerts
  for delete to authenticated
  using ((select private.is_active_admin()));
