-- Phase 03: user profiles, Row Level Security and Auth integration.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  role public.app_role not null default 'customer',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_full_name_check check (
    full_name is null
    or (full_name = btrim(full_name) and char_length(full_name) between 1 and 100)
  )
);

comment on table public.profiles is
  'One row per Auth user. role and is_active are changed only by trusted SQL.';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- Second line of defence behind the column grants below: API roles can never
-- change privilege columns, even if a later migration grants too much.
-- Deliberately SECURITY INVOKER, so current_user is the caller.
create function private.protect_profile_privileges()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated')
    and (
      new.id is distinct from old.id
      or new.role is distinct from old.role
      or new.is_active is distinct from old.is_active
      or new.created_at is distinct from old.created_at
    )
  then
    raise exception 'profile privilege columns cannot be changed' using errcode = '42501';
  end if;
  return new;
end
$$;

revoke all on function private.protect_profile_privileges() from public;

create trigger profiles_protect_privileges
  before update on public.profiles
  for each row execute function private.protect_profile_privileges();

-- ---------------------------------------------------------------------------
-- Privileges: start from nothing, then grant exactly what is needed.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;

revoke all on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (full_name) on table public.profiles to authenticated;
-- Server-side administration only (this key bypasses RLS). The app never uses it.
grant select, insert, update, delete on table public.profiles to service_role;

-- SECURITY DEFINER so the policy below can look at profiles without recursing
-- into itself. It takes no arguments and only answers about the caller.
create function private.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
      and is_active
  )
$$;

revoke all on function private.is_active_admin() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_active_admin() to authenticated;

-- Everyone signed in reads their own row (an inactive user must be able to
-- learn that they are inactive). Active admins read every row.
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.is_active_admin()));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) and is_active)
  with check (id = (select auth.uid()) and is_active);

-- No insert or delete policies: rows are created by the trigger below and
-- removed by the cascade from auth.users.

-- ---------------------------------------------------------------------------
-- Create a profile for every new Auth user.
-- Sign-up metadata is user-controlled: only the display name is read from it.
-- The role is always the default ('customer').
-- ---------------------------------------------------------------------------
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, private.clean_full_name(new.raw_user_meta_data ->> 'full_name'))
  on conflict (id) do nothing;
  return new;
end
$$;

revoke all on function private.handle_new_user() from public;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Backfill users that existed before this migration. Safe to run again.
insert into public.profiles (id, full_name)
select id, private.clean_full_name(raw_user_meta_data ->> 'full_name')
from auth.users
on conflict (id) do nothing;
