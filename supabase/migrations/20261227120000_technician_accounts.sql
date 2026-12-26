-- Technician accounts: a technician record can be linked to one login account.
--
-- Design, same shape as the owner RPCs (20261226120100):
--   * `technicians.profile_id` is the link. One account links to at most one
--     technician record and one record to at most one account (unique column).
--     Deleting the account unlinks the record; the record itself stays.
--   * Only the active owner links or unlinks, through the guarded RPCs below.
--     Nobody can write `profile_id` through the Data API (no column grant),
--     and a trigger refuses it again if a later grant ever widens.
--   * A linked, active technician reads and edits only their own record, and
--     only name, description, specialties, service_areas and photo_path. The
--     slug, phone, WhatsApp, activation, publication and sort order stay with
--     the shop: RLS picks the row, the trigger picks the columns.
--   * The same technician manages photo files only inside their own folder
--     (`<technician id>/...`) in the private technician-photos bucket.
--   * Changing a linked technician's role to anything else unlinks the record
--     in the same RPC, so a link never outlives the technician role. Setting
--     the role back to 'technician' needs a link, so it goes through the
--     grant form again rather than resurrecting an old one.

alter table public.technicians
  add column profile_id uuid unique
    references public.profiles (id) on delete set null;

comment on column public.technicians.profile_id is
  'The login account linked to this technician, or null. Set only by the owner RPCs; unique, so one account per record.';
comment on table public.technicians is
  'Technicians directory. Visitors see published, active rows only; an active admin manages all rows; a linked technician edits only their own row''s name, description, specialties, service areas and photo.';

-- `profile_id` is an account identifier: visitors never read it. The table-wide
-- SELECT grant from 20261223120000 becomes column grants, so new columns stay
-- private by default. Signed-in users may read `profile_id` (RLS still picks
-- the rows: published ones, their own, or all for an admin), which the
-- technician page needs to find its own record.
revoke select on table public.technicians from anon, authenticated;
grant select (id, name, slug, phone, whatsapp, description, specialties,
              service_areas, is_active, is_published, sort_order, photo_path,
              created_at, updated_at)
  on table public.technicians to anon, authenticated;
grant select (profile_id) on table public.technicians to authenticated;
-- Deliberately no insert/update grant on profile_id for anyone through the API.

-- SECURITY DEFINER, no arguments, answers only about the caller (same pattern
-- as private.is_active_admin). The role comes from profiles, never the token.
create function private.is_active_technician()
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
      and role = 'technician'
      and is_active
  )
$$;

revoke all on function private.is_active_technician() from public;
grant execute on function private.is_active_technician() to authenticated;

-- Second line of defence behind RLS and the column grants: through the API,
-- anyone who is not an active admin (owner included) may change only the
-- self-service columns of a technician row. The owner RPCs run as the
-- function owner, not as 'authenticated', so linking still works there.
-- Deliberately SECURITY INVOKER, so current_user is the caller.
create function private.protect_technician_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated')
    and not (select private.is_active_admin())
    and (
      new.id is distinct from old.id
      or new.slug is distinct from old.slug
      or new.phone is distinct from old.phone
      or new.whatsapp is distinct from old.whatsapp
      or new.is_active is distinct from old.is_active
      or new.is_published is distinct from old.is_published
      or new.sort_order is distinct from old.sort_order
      or new.profile_id is distinct from old.profile_id
      or new.created_at is distinct from old.created_at
    )
  then
    raise exception 'technician_columns_protected' using errcode = '42501';
  end if;
  return new;
end
$$;

revoke all on function private.protect_technician_columns() from public;

create trigger technicians_protect_columns
  before update on public.technicians
  for each row execute function private.protect_technician_columns();

-- The linked technician reads their own record even while it is a draft or
-- deactivated by the shop, and edits that record only. No insert or delete:
-- records are created and removed by the shop.
create policy technicians_technician_select_self on public.technicians
  for select to authenticated
  using (
    profile_id = (select auth.uid())
    and (select private.is_active_technician())
  );

create policy technicians_technician_update_self on public.technicians
  for update to authenticated
  using (
    profile_id = (select auth.uid())
    and (select private.is_active_technician())
  )
  with check (
    profile_id = (select auth.uid())
    and (select private.is_active_technician())
  );

-- Photo files: the linked technician reads, uploads, replaces and deletes
-- only inside their own folder. The folder is the technician id, and the
-- exists() proves that record is linked to the caller. (The subquery is
-- itself under technicians RLS, where the self policy above matches.)
create policy technician_photos_objects_technician_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'technician-photos'
    and (select private.is_active_technician())
    and exists (
      select 1 from public.technicians
      where technicians.id::text = split_part(objects.name, '/', 1)
        and technicians.profile_id = (select auth.uid())
    )
  );

create policy technician_photos_objects_technician_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'technician-photos'
    and (select private.is_active_technician())
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    and exists (
      select 1 from public.technicians
      where technicians.id::text = split_part(objects.name, '/', 1)
        and technicians.profile_id = (select auth.uid())
    )
  );

create policy technician_photos_objects_technician_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'technician-photos'
    and (select private.is_active_technician())
    and exists (
      select 1 from public.technicians
      where technicians.id::text = split_part(objects.name, '/', 1)
        and technicians.profile_id = (select auth.uid())
    )
  )
  with check (
    bucket_id = 'technician-photos'
    and (select private.is_active_technician())
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    and exists (
      select 1 from public.technicians
      where technicians.id::text = split_part(objects.name, '/', 1)
        and technicians.profile_id = (select auth.uid())
    )
  );

create policy technician_photos_objects_technician_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'technician-photos'
    and (select private.is_active_technician())
    and exists (
      select 1 from public.technicians
      where technicians.id::text = split_part(objects.name, '/', 1)
        and technicians.profile_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- Account RPCs, recreated because every return shape gains the link columns.
-- A return type cannot be changed in place, so the old functions drop first.
-- ---------------------------------------------------------------------------
drop function public.list_accounts();
drop function public.grant_admin_by_email(text);
drop function public.set_account_access(uuid, public.app_role, boolean);

-- Every account, owner first, with its linked technician record if any.
create function public.list_accounts()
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
stable
security definer
set search_path = ''
as $$
begin
  if not (select private.is_active_owner()) then
    raise exception 'owner_required' using errcode = '42501';
  end if;

  return query
    select p.id, u.email::text, p.full_name, p.role, p.is_active, p.created_at,
           t.id, t.name
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.technicians t on t.profile_id = p.id
    order by
      case p.role when 'owner' then 0 when 'admin' then 1 when 'technician' then 2 else 3 end,
      p.created_at,
      p.id;
end
$$;

-- Give an existing, confirmed account full admin permissions. Granting admin
-- to a linked technician unlinks the record: the link belongs to the
-- technician role only.
create function public.grant_admin_by_email(target_email text)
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

  update public.technicians t
  set profile_id = null
  where t.profile_id = target_id;

  return query
    select p.id, u.email::text, p.full_name, p.role, p.is_active, p.created_at,
           t.id, t.name
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.technicians t on t.profile_id = p.id
    where p.id = target_id;
end
$$;

-- Give an existing, confirmed account the technician role and link it to an
-- existing technician record. Re-granting the same account and record is a
-- no-op that reactivates the account. A record linked to another account, or
-- an account linked to another record, is refused: unlink first by changing
-- the role, so a link never moves silently.
create function public.grant_technician_by_email(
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
  where lower(u.email) = lower(btrim(coalesce(target_email, '')))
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
    set profile_id = target_id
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

-- Change one account's role (admin, technician or customer) and activation
-- together. 'technician' is accepted only while a record is linked (the
-- grant above creates the link); any other role unlinks the record.
-- Deactivating a technician keeps the link, so reactivating restores access.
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

  return query
    select p.id, u.email::text, p.full_name, p.role, p.is_active, p.created_at,
           t.id, t.name
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.technicians t on t.profile_id = p.id
    where p.id = target_id;
end
$$;

revoke all on function public.list_accounts() from public, anon;
revoke all on function public.grant_admin_by_email(text) from public, anon;
revoke all on function public.grant_technician_by_email(text, uuid) from public, anon;
revoke all on function public.set_account_access(uuid, public.app_role, boolean)
  from public, anon;
grant execute on function public.list_accounts() to authenticated;
grant execute on function public.grant_admin_by_email(text) to authenticated;
grant execute on function public.grant_technician_by_email(text, uuid) to authenticated;
grant execute on function public.set_account_access(uuid, public.app_role, boolean)
  to authenticated;
