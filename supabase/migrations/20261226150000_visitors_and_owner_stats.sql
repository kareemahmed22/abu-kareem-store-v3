-- Visitor counting and the owner's statistics dashboard.
--
-- Privacy by design: a page view stores only a random visitor id the browser
-- generated for itself (localStorage) and the path. No IP address, no device
-- fingerprint, no user agent, and no link to an account. Anyone may insert a
-- view (that is the point of counting), nobody may read the table through the
-- Data API: the owner reads aggregates through the guarded RPCs below, which
-- reuse private.is_active_owner() from the owner-accounts migration.

create table public.page_views (
  id bigint generated always as identity primary key,
  visitor_id uuid not null,
  path text not null,
  created_at timestamptz not null default now(),
  constraint page_views_path_check check (
    path like '/%'
    and char_length(path) between 1 and 200
    -- Paths only: no query strings, so nothing personal can ride along.
    and path !~ '[?#]'
  )
);

comment on table public.page_views is
  'Anonymous page views: random visitor id + path only. Insert-only via the Data API; the owner reads aggregates via RPC.';

create index page_views_created_at_idx on public.page_views (created_at desc);
create index page_views_visitor_id_idx on public.page_views (visitor_id);

alter table public.page_views enable row level security;

revoke all on table public.page_views from public, anon, authenticated;
grant insert on table public.page_views to anon, authenticated;
grant select, insert, update, delete on table public.page_views to service_role;
grant usage, select on sequence public.page_views_id_seq to anon, authenticated;

-- Insert-only: there is deliberately no select/update/delete policy, so the
-- rows are write-only for every API role.
create policy page_views_insert on public.page_views
  for insert to anon, authenticated
  with check (true);

-- ---------------------------------------------------------------------------
-- Owner statistics in one call. "Today" is the shop's day (Africa/Cairo).
-- ---------------------------------------------------------------------------
create function public.owner_stats()
returns table (
  registered_count bigint,
  registered_last_7_days bigint,
  unique_visitors bigint,
  visits_today bigint,
  unique_visitors_today bigint,
  visits_last_7_days bigint,
  unique_visitors_last_7_days bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  today_start timestamptz :=
    date_trunc('day', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo';
  week_start timestamptz := now() - interval '7 days';
begin
  if not (select private.is_active_owner()) then
    raise exception 'owner_required' using errcode = '42501';
  end if;

  return query
    select
      (select count(*) from public.profiles),
      (select count(*) from public.profiles where created_at >= week_start),
      (select count(distinct visitor_id) from public.page_views),
      (select count(*) from public.page_views where created_at >= today_start),
      (select count(distinct visitor_id) from public.page_views
        where created_at >= today_start),
      (select count(*) from public.page_views where created_at >= week_start),
      (select count(distinct visitor_id) from public.page_views
        where created_at >= week_start);
end
$$;

-- ---------------------------------------------------------------------------
-- The newest registrations, for the owner only (emails live in auth.users).
-- ---------------------------------------------------------------------------
create function public.recent_registrations(max_rows integer default 10)
returns table (
  email text,
  full_name text,
  role public.app_role,
  is_active boolean,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select private.is_active_owner()) then
    raise exception 'owner_required' using errcode = '42501';
  end if;

  return query
    select u.email::text, p.full_name, p.role, p.is_active, p.created_at
    from public.profiles p
    join auth.users u on u.id = p.id
    order by p.created_at desc, p.id
    limit least(greatest(coalesce(max_rows, 10), 1), 50);
end
$$;

revoke all on function public.owner_stats() from public, anon;
revoke all on function public.recent_registrations(integer) from public, anon;
grant execute on function public.owner_stats() to authenticated;
grant execute on function public.recent_registrations(integer) to authenticated;
