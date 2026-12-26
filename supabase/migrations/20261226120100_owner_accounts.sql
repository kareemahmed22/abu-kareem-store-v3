-- Owner role, step 2 of 2: account management through guarded RPCs.
--
-- Design: the column grants and the protect_profile_privileges trigger on
-- public.profiles are unchanged, so nobody can change a role or is_active
-- through the Data API directly. The only channel is the three SECURITY
-- DEFINER functions below, each of which first proves the caller is an
-- active owner. Inside a definer function current_user is the function
-- owner, so the trigger lets the guarded update through; that narrow hole
-- is the point, and it is fenced by the checks in each function.
--
-- The owner role itself is never granted here: it is assigned only by
-- trusted SQL (supabase/scripts/bootstrap_owner.sql), and no RPC can
-- modify an owner row, so the last owner cannot be removed from the app.

-- The owner inherits every admin policy (catalog, storage, technicians,
-- reading profiles) because they all go through this one helper.
create or replace function private.is_active_admin()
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
      and role in ('admin', 'owner')
      and is_active
  )
$$;

create function private.is_active_owner()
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
      and role = 'owner'
      and is_active
  )
$$;

revoke all on function private.is_active_owner() from public;
grant execute on function private.is_active_owner() to authenticated;

comment on table public.profiles is
  'One row per Auth user. role and is_active change only via the owner RPCs or trusted SQL.';

-- ---------------------------------------------------------------------------
-- List every account. profiles has no email column (it lives in auth.users
-- so it cannot drift), so the join happens here, for the owner only.
-- ---------------------------------------------------------------------------
create function public.list_accounts()
returns table (
  id uuid,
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
    select p.id, u.email::text, p.full_name, p.role, p.is_active, p.created_at
    from public.profiles p
    join auth.users u on u.id = p.id
    order by
      case p.role when 'owner' then 0 when 'admin' then 1 else 2 end,
      p.created_at,
      p.id;
end
$$;

-- ---------------------------------------------------------------------------
-- Give an existing, confirmed account full admin permissions. The account
-- itself is created in the Supabase dashboard (Authentication > Users);
-- this only sets its profile. Re-granting an admin reactivates them.
-- ---------------------------------------------------------------------------
create function public.grant_admin_by_email(target_email text)
returns table (
  id uuid,
  email text,
  full_name text,
  role public.app_role,
  is_active boolean,
  created_at timestamptz
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target_id uuid;
  target_role public.app_role;
begin
  if not (select private.is_active_owner()) then
    raise exception 'owner_required' using errcode = '42501';
  end if;

  select u.id into target_id
  from auth.users u
  where lower(u.email) = lower(btrim(coalesce(target_email, '')))
    and u.email_confirmed_at is not null;

  if target_id is null then
    raise exception 'account_not_found' using errcode = 'P0002';
  end if;
  if target_id = (select auth.uid()) then
    raise exception 'cannot_modify_self' using errcode = '42501';
  end if;

  select p.role into target_role
  from public.profiles p
  where p.id = target_id
  for update;

  if target_role = 'owner' then
    raise exception 'cannot_modify_owner' using errcode = '42501';
  end if;

  insert into public.profiles (id, role, is_active)
  values (target_id, 'admin', true)
  on conflict (id) do update set role = 'admin', is_active = true;

  return query
    select p.id, u.email::text, p.full_name, p.role, p.is_active, p.created_at
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = target_id;
end
$$;

-- ---------------------------------------------------------------------------
-- Change one account's role (admin or customer) and activation together.
-- Revoking admin is new_role = 'customer'; deactivating is
-- new_is_active = false and takes effect on the next request, because the
-- app and RLS read is_active every time. Owners are untouchable here.
-- ---------------------------------------------------------------------------
create function public.set_account_access(
  target_id uuid,
  new_role public.app_role,
  new_is_active boolean
)
returns table (
  id uuid,
  email text,
  full_name text,
  role public.app_role,
  is_active boolean,
  created_at timestamptz
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target_role public.app_role;
begin
  if not (select private.is_active_owner()) then
    raise exception 'owner_required' using errcode = '42501';
  end if;
  if new_role = 'owner' then
    raise exception 'owner_role_sql_only' using errcode = '42501';
  end if;
  if new_role not in ('admin', 'customer') then
    raise exception 'role_not_manageable' using errcode = '42501';
  end if;
  if target_id = (select auth.uid()) then
    raise exception 'cannot_modify_self' using errcode = '42501';
  end if;

  select p.role into target_role
  from public.profiles p
  where p.id = target_id
  for update;

  if not found then
    raise exception 'account_not_found' using errcode = 'P0002';
  end if;
  if target_role = 'owner' then
    raise exception 'cannot_modify_owner' using errcode = '42501';
  end if;

  update public.profiles p
  set role = new_role, is_active = new_is_active
  where p.id = target_id;

  return query
    select p.id, u.email::text, p.full_name, p.role, p.is_active, p.created_at
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = target_id;
end
$$;

revoke all on function public.list_accounts() from public, anon;
revoke all on function public.grant_admin_by_email(text) from public, anon;
revoke all on function public.set_account_access(uuid, public.app_role, boolean)
  from public, anon;
grant execute on function public.list_accounts() to authenticated;
grant execute on function public.grant_admin_by_email(text) to authenticated;
grant execute on function public.set_account_access(uuid, public.app_role, boolean)
  to authenticated;
