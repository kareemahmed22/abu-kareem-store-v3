-- Add a technician from the site, account link included: no dashboard step.
--
-- Before this migration, linking a technician record to a login account was
-- owner-only, from the accounts page, and the account had to exist and be
-- confirmed first (20261227120000). The shop owner asked to add a technician
-- in one easy form instead. Design:
--   * `technicians.pending_email` holds the email typed in the add form when
--     no confirmed account has it yet. It is private: no column grant for
--     anon/authenticated, so it never leaks through the Data API for a
--     published technician. Admins read it only through
--     list_technician_account_links() below.
--   * create_technician_with_account_link() inserts the record and links it
--     in one transaction: a confirmed account with that email is linked and
--     given the technician role immediately; otherwise the email is saved as
--     pending. Owner and manager (admin) may both call it; the function
--     itself proves the caller is an active admin, same as the RLS policies.
--   * set_technician_account_email() is the same link step for an existing
--     record (the edit form): set, change or clear the pending email, or
--     link at once when the account exists. A record already linked to an
--     account cannot be re-pointed here; unlinking stays with the owner on
--     the accounts page.
--   * A trigger on auth.users claims the pending link when the technician
--     registers with that email and the email is confirmed (Google sign-in
--     arrives confirmed; email/password arrives when the confirmation lands),
--     so the role and link happen with no shop intervention. It never
--     demotes an owner/admin, never reactivates a deactivated account, and
--     never fails the sign-up: on any problem the email simply stays pending
--     and the shop can re-save it from the edit form.
--   * Guards shared by every path: the caller's own account and owner/admin
--     accounts are refused (adding a technician never demotes the shop), a
--     deactivated account is refused instead of silently reactivated, one
--     account links to one record, and one pending email waits on one record.

alter table public.technicians
  add column pending_email text,
  add constraint technicians_pending_email_check check (
    pending_email is null
    or (
      pending_email = lower(btrim(pending_email))
      and char_length(pending_email) between 3 and 254
      and pending_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    )
  ),
  -- A record is linked, waiting, or neither; never linked and waiting.
  add constraint technicians_link_state_check check (
    profile_id is null or pending_email is null
  );

create unique index technicians_pending_email_key
  on public.technicians (pending_email)
  where pending_email is not null;

comment on column public.technicians.pending_email is
  'Email waiting to be claimed by a future confirmed account, or null. Private: no API column grant; read by admins only via list_technician_account_links().';
comment on table public.technicians is
  'Technicians directory. Visitors see published, active rows only; an active admin manages all rows and adds a technician with an immediate or pending account link; a linked technician reads their own row and proposes photo/bio/phone changes for the owner to approve (technician_change_requests).';

-- Deliberately no select/insert/update grant on pending_email for anyone
-- through the API: the RPCs below are the only channel, exactly like
-- profile_id. The column-protection trigger also names it, as a second line
-- of defence if a later grant ever widens.
create or replace function private.protect_technician_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated')
    and not (select private.is_active_admin())
    and (
      new.id is distinct from old.id
      or new.name is distinct from old.name
      or new.slug is distinct from old.slug
      or new.phone is distinct from old.phone
      or new.whatsapp is distinct from old.whatsapp
      or new.description is distinct from old.description
      or new.specialties is distinct from old.specialties
      or new.service_areas is distinct from old.service_areas
      or new.is_active is distinct from old.is_active
      or new.is_published is distinct from old.is_published
      or new.sort_order is distinct from old.sort_order
      or new.photo_path is distinct from old.photo_path
      or new.profile_id is distinct from old.profile_id
      or new.pending_email is distinct from old.pending_email
      or new.created_at is distinct from old.created_at
    )
  then
    raise exception 'technician_columns_protected' using errcode = '42501';
  end if;
  return new;
end
$$;

-- ---------------------------------------------------------------------------
-- The shared link step. SECURITY DEFINER and private: only the guarded RPCs
-- below call it (they run as the function owner), never the API directly.
-- The caller check (active admin) is the RPC's job; this function owns the
-- target checks. Returns 'linked', 'pending' or 'none'.
-- ---------------------------------------------------------------------------
create function private.link_technician_by_email(
  p_technician_id uuid,
  p_email text
)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  normalized text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  linked_profile uuid;
  linked_email text;
  target_id uuid;
  target_confirmed_at timestamptz;
  target_role public.app_role;
  target_active boolean;
begin
  if normalized is not null
    and (char_length(normalized) > 254
      or normalized !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
  then
    raise exception 'email_invalid' using errcode = '23514';
  end if;

  select t.profile_id into linked_profile
  from public.technicians t
  where t.id = p_technician_id
  for update;

  if not found then
    raise exception 'technician_not_found' using errcode = 'P0002';
  end if;

  -- Already linked: re-saving the same email is a no-op (the edit form
  -- always submits it); anything else would re-point the record, which
  -- stays an owner decision on the accounts page.
  if linked_profile is not null then
    select lower(u.email) into linked_email
    from auth.users u
    where u.id = linked_profile;
    if normalized is not null and normalized = linked_email then
      return 'linked';
    end if;
    raise exception 'technician_already_linked' using errcode = '23505';
  end if;

  if normalized is null then
    update public.technicians t
    set pending_email = null
    where t.id = p_technician_id;
    return 'none';
  end if;

  if exists (
    select 1 from public.technicians t
    where t.pending_email = normalized
      and t.id <> p_technician_id
  ) then
    raise exception 'pending_email_taken' using errcode = '23505';
  end if;

  -- A confirmed account with this email links now; a missing or unconfirmed
  -- one leaves the email pending until registration/confirmation claims it.
  select u.id, u.email_confirmed_at into target_id, target_confirmed_at
  from auth.users u
  where lower(u.email) = normalized
  order by (u.email_confirmed_at is null), u.created_at
  limit 1;

  if target_id is null or target_confirmed_at is null then
    update public.technicians t
    set pending_email = normalized
    where t.id = p_technician_id;
    return 'pending';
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
  if target_role = 'admin' then
    raise exception 'account_is_admin' using errcode = '42501';
  end if;
  if target_active is false then
    raise exception 'account_inactive' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.technicians t
    where t.profile_id = target_id
      and t.id <> p_technician_id
  ) then
    raise exception 'account_already_linked' using errcode = '23505';
  end if;

  insert into public.profiles (id, role, is_active)
  values (target_id, 'technician', true)
  on conflict (id) do update set role = 'technician', is_active = true;

  update public.technicians t
  set profile_id = target_id, pending_email = null
  where t.id = p_technician_id;

  return 'linked';
end
$$;

revoke all on function private.link_technician_by_email(uuid, text) from public;

-- ---------------------------------------------------------------------------
-- Add a technician in one step: record + immediate link or pending email,
-- atomically, so a refused link never leaves a half-added record behind.
-- The slug is chosen by the app (it retries generated ones on a clash,
-- which surfaces as the technicians_slug_key unique violation).
-- ---------------------------------------------------------------------------
create function public.create_technician_with_account_link(
  p_name text,
  p_slug text,
  p_phone text,
  p_whatsapp text,
  p_description text,
  p_specialties text[],
  p_service_areas text[],
  p_is_published boolean,
  p_email text
)
returns table (
  technician_id uuid,
  link_status text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  new_id uuid;
  status text;
begin
  if not (select private.is_active_admin()) then
    raise exception 'admin_required' using errcode = '42501';
  end if;

  insert into public.technicians (
    name, slug, phone, whatsapp, description, specialties, service_areas,
    is_active, is_published, sort_order
  ) values (
    p_name, p_slug, p_phone, p_whatsapp, p_description, p_specialties,
    p_service_areas, true, coalesce(p_is_published, false), 0
  )
  returning id into new_id;

  status := private.link_technician_by_email(new_id, p_email);

  return query select new_id, status;
end
$$;

-- The same link step for an existing record (edit form): link now, save or
-- change the pending email, or clear it with an empty email.
create function public.set_technician_account_email(
  p_technician_id uuid,
  p_email text
)
returns table (
  technician_id uuid,
  link_status text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  status text;
begin
  if not (select private.is_active_admin()) then
    raise exception 'admin_required' using errcode = '42501';
  end if;

  status := private.link_technician_by_email(p_technician_id, p_email);

  return query select p_technician_id, status;
end
$$;

-- Link state for the admin list and edit page: only records that are linked
-- or waiting, with the account email or the pending email. This is the one
-- place pending_email is readable, and only by an active admin.
create function public.list_technician_account_links()
returns table (
  technician_id uuid,
  link_status text,
  email text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select private.is_active_admin()) then
    raise exception 'admin_required' using errcode = '42501';
  end if;

  return query
    select t.id,
           case when t.profile_id is not null then 'linked' else 'pending' end,
           coalesce(lower(u.email), t.pending_email)
    from public.technicians t
    left join auth.users u on u.id = t.profile_id
    where t.profile_id is not null or t.pending_email is not null;
end
$$;

revoke all on function public.create_technician_with_account_link(
  text, text, text, text, text, text[], text[], boolean, text) from public, anon;
revoke all on function public.set_technician_account_email(uuid, text) from public, anon;
revoke all on function public.list_technician_account_links() from public, anon;
grant execute on function public.create_technician_with_account_link(
  text, text, text, text, text, text[], text[], boolean, text) to authenticated;
grant execute on function public.set_technician_account_email(uuid, text) to authenticated;
grant execute on function public.list_technician_account_links() to authenticated;

-- ---------------------------------------------------------------------------
-- Claim a pending link on registration. Fires when an account is created
-- already confirmed (Google) and when an email confirmation lands (the
-- confirmation link, or an email change to the pending address). Only a
-- confirmed email claims: registering someone else's address without
-- proving it gets nothing. The name sorts after on_auth_user_created, so
-- the profile row exists; the upsert covers it either way.
-- ---------------------------------------------------------------------------
create function private.claim_pending_technician_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  tech_id uuid;
  target_role public.app_role;
  target_active boolean;
begin
  if new.email is null or new.email_confirmed_at is null then
    return new;
  end if;

  begin
    select t.id into tech_id
    from public.technicians t
    where t.pending_email = lower(btrim(new.email))
    for update skip locked;

    if tech_id is null then
      return new;
    end if;

    select p.role, p.is_active into target_role, target_active
    from public.profiles p
    where p.id = new.id
    for update;

    -- Never demote the shop, never reactivate a deactivated account, never
    -- steal a second record: the email stays pending for the shop to sort
    -- out from the edit form.
    if target_role in ('owner', 'admin') or target_active is false then
      return new;
    end if;
    if exists (
      select 1 from public.technicians t
      where t.profile_id = new.id and t.id <> tech_id
    ) then
      return new;
    end if;

    insert into public.profiles (id, role, is_active)
    values (new.id, 'technician', true)
    on conflict (id) do update set role = 'technician';

    update public.technicians t
    set profile_id = new.id, pending_email = null
    where t.id = tech_id;
  exception
    when others then
      -- A claim problem must never break sign-up itself.
      raise warning 'technician pending link claim failed: %', sqlerrm;
  end;

  return new;
end
$$;

revoke all on function private.claim_pending_technician_link() from public;

create trigger on_auth_user_technician_claim
  after insert or update of email, email_confirmed_at on auth.users
  for each row execute function private.claim_pending_technician_link();

-- ---------------------------------------------------------------------------
-- Keep the owner RPCs consistent with pending emails: linking a record
-- clears its pending email, an email waiting on another record is refused
-- instead of silently stolen, and making an account an admin supersedes
-- any pending technician claim on its email.
-- ---------------------------------------------------------------------------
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
  target_role public.app_role;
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

  select u.id into target_id
  from auth.users u
  where lower(u.email) = normalized
    and u.email_confirmed_at is not null;

  if target_id is null then
    raise exception 'account_not_found' using errcode = 'P0002';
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

  select p.role into target_role
  from public.profiles p
  where p.id = target_id
  for update;

  if target_role = 'owner' then
    raise exception 'cannot_modify_owner' using errcode = '42501';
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
  target_role public.app_role;
begin
  if not (select private.is_active_owner()) then
    raise exception 'owner_required' using errcode = '42501';
  end if;

  select u.id into target_id
  from auth.users u
  where lower(u.email) = normalized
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

create or replace function public.set_account_access(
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
  target_role public.app_role;
begin
  if not (select private.is_active_owner()) then
    raise exception 'owner_required' using errcode = '42501';
  end if;
  if new_role = 'owner' then
    raise exception 'owner_role_sql_only' using errcode = '42501';
  end if;
  if new_role not in ('admin', 'technician', 'customer') then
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
  if new_role = 'technician'
    and not exists (select 1 from public.technicians t where t.profile_id = target_id)
  then
    raise exception 'technician_not_linked' using errcode = '42501';
  end if;

  update public.profiles p
  set role = new_role, is_active = new_is_active
  where p.id = target_id;

  if new_role <> 'technician' then
    update public.technicians t
    set profile_id = null
    where t.profile_id = target_id;
  end if;

  if new_role = 'admin' then
    update public.technicians t
    set pending_email = null
    where t.pending_email = (
      select lower(u.email) from auth.users u where u.id = target_id
    );
  end if;

  return query
    select p.id, u.email::text, p.full_name, p.role, p.is_active, p.created_at,
           t.id, t.name
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.technicians t on t.profile_id = p.id
    where p.id = target_id;
end
$$;
