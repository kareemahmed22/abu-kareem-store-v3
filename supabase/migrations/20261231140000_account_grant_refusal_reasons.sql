-- Every grant refusal gets its own machine reason, so the accounts page can
-- say what happened and what to do next instead of a generic failure.
--
-- Before this migration the owner grant RPCs (20261231130000) collapsed
-- three different situations:
--   * an unregistered email and a registered-but-unconfirmed email both
--     raised account_not_found, so the owner could not tell whether to ask
--     the person to register or just to confirm;
--   * granting an admin the technician role silently demoted the shop
--     manager, and granting a deactivated account silently reactivated it
--     (the technicians-page link step already refused both: account_is_admin
--     and account_inactive in private.link_technician_by_email).
-- Now grant_admin_by_email / grant_technician_by_email raise
-- email_not_confirmed, account_is_admin and account_inactive distinctly,
-- matching the technicians-page path. The app maps every reason to an
-- Arabic message with the next step; nothing else changes: same signatures,
-- same return shape, same owner-only guard, same unlink/supersede rules.

create or replace function public.grant_technician_by_email(
  target_email text,
  target_technician_id uuid
)
returns table (
  id uuid,
  email text,
  full_name text,
  role public.app_role,
  is_active boolean,
  created_at timestamptz,
  technician_id uuid,
  technician_name text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  normalized text := lower(btrim(coalesce(target_email, '')));
  target_id uuid;
  target_confirmed_at timestamptz;
  target_role public.app_role;
  target_active boolean;
  linked_profile uuid;
  existing_technician uuid;
begin
  if not (select private.is_active_owner()) then
    raise exception 'owner_required' using errcode = '42501';
  end if;

  select t.profile_id into linked_profile
  from public.technicians t
  where t.id = target_technician_id
  for update;

  if not found then
    raise exception 'technician_not_found' using errcode = 'P0002';
  end if;

  -- A confirmed account wins over an unconfirmed duplicate of the same
  -- email; only when no confirmed account exists do the two refusals
  -- below tell "never registered" apart from "registered, not confirmed".
  select u.id, u.email_confirmed_at into target_id, target_confirmed_at
  from auth.users u
  where lower(u.email) = normalized
  order by (u.email_confirmed_at is null), u.created_at
  limit 1;

  if target_id is null then
    raise exception 'account_not_found' using errcode = 'P0002';
  end if;
  if target_confirmed_at is null then
    raise exception 'email_not_confirmed' using errcode = '42501';
  end if;
  if target_id = (select auth.uid()) then
    raise exception 'cannot_modify_self' using errcode = '42501';
  end if;
  if linked_profile is not null and linked_profile <> target_id then
    raise exception 'technician_already_linked' using errcode = '23505';
  end if;
  if exists (
    select 1 from public.technicians t
    where t.pending_email = normalized
      and t.id <> target_technician_id
  ) then
    raise exception 'pending_email_taken' using errcode = '23505';
  end if;

  select p.role, p.is_active into target_role, target_active
  from public.profiles p
  where p.id = target_id
  for update;

  if target_role = 'owner' then
    raise exception 'cannot_modify_owner' using errcode = '42501';
  end if;
  -- Never demote the shop by accident: the owner lowers the role from the
  -- accounts list first, then links the record here.
  if target_role = 'admin' then
    raise exception 'account_is_admin' using errcode = '42501';
  end if;
  -- Never reactivate a deactivated account by accident either.
  if target_active is false then
    raise exception 'account_inactive' using errcode = '42501';
  end if;

  select t.id into existing_technician
  from public.technicians t
  where t.profile_id = target_id
  for update;

  if existing_technician is not null and existing_technician <> target_technician_id then
    raise exception 'account_already_linked' using errcode = '23505';
  end if;

  insert into public.profiles (id, role, is_active)
  values (target_id, 'technician', true)
  on conflict (id) do update set role = 'technician', is_active = true;

  begin
    update public.technicians t
    set profile_id = target_id, pending_email = null
    where t.id = target_technician_id;
  exception
    when unique_violation then
      raise exception 'technician_already_linked' using errcode = '23505';
  end;

  return query
    select p.id, u.email::text, p.full_name, p.role, p.is_active, p.created_at,
           t.id, t.name
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.technicians t on t.profile_id = p.id
    where p.id = target_id;
end
$$;

create or replace function public.grant_admin_by_email(target_email text)
returns table (
  id uuid,
  email text,
  full_name text,
  role public.app_role,
  is_active boolean,
  created_at timestamptz,
  technician_id uuid,
  technician_name text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  normalized text := lower(btrim(coalesce(target_email, '')));
  target_id uuid;
  target_confirmed_at timestamptz;
  target_role public.app_role;
  target_active boolean;
begin
  if not (select private.is_active_owner()) then
    raise exception 'owner_required' using errcode = '42501';
  end if;

  select u.id, u.email_confirmed_at into target_id, target_confirmed_at
  from auth.users u
  where lower(u.email) = normalized
  order by (u.email_confirmed_at is null), u.created_at
  limit 1;

  if target_id is null then
    raise exception 'account_not_found' using errcode = 'P0002';
  end if;
  if target_confirmed_at is null then
    raise exception 'email_not_confirmed' using errcode = '42501';
  end if;
  if target_id = (select auth.uid()) then
    raise exception 'cannot_modify_self' using errcode = '42501';
  end if;

  select p.role, p.is_active into target_role, target_active
  from public.profiles p
  where p.id = target_id
  for update;

  if target_role = 'owner' then
    raise exception 'cannot_modify_owner' using errcode = '42501';
  end if;
  if target_active is false then
    raise exception 'account_inactive' using errcode = '42501';
  end if;

  insert into public.profiles (id, role, is_active)
  values (target_id, 'admin', true)
  on conflict (id) do update set role = 'admin', is_active = true;

  update public.technicians t
  set profile_id = null
  where t.profile_id = target_id;

  -- The admin grant supersedes a pending technician claim on this email.
  update public.technicians t
  set pending_email = null
  where t.pending_email = normalized;

  return query
    select p.id, u.email::text, p.full_name, p.role, p.is_active, p.created_at,
           t.id, t.name
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.technicians t on t.profile_id = p.id
    where p.id = target_id;
end
$$;
