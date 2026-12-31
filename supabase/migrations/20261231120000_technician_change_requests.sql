-- Technician change requests: a technician proposes, the owner decides.
--
-- A linked technician may now change only three things about themselves --
-- their photo, their bio (description) and their phone number -- and none of
-- it is published directly. Each proposal lands in
-- public.technician_change_requests as the technician's single pending
-- request (editing again updates that same request), and only the active
-- owner approves or rejects it, through the guarded RPCs below. Approving
-- applies the proposal to public.technicians in the same transaction;
-- rejecting leaves the record untouched. The app then removes whichever
-- photo file the decision made obsolete (the old one after an approval, the
-- proposed one after a rejection).
--
-- Name, specialties and service areas are shop-managed from now on: the
-- technician's direct UPDATE policy on public.technicians is dropped and the
-- column-protection trigger refuses every column change from a non-admin, so
-- the approval RPC (SECURITY DEFINER, running as the function owner) and the
-- shop's own admin screens are the only writers left.
--
-- Photo files need no new Storage policy: the proposed photo lives in the
-- technician's own folder, which the technician and any admin (the owner
-- included) may already read, and it stays private because the public read
-- policy only matches the path the technician row currently points at.

create table public.technician_change_requests (
  id uuid primary key default gen_random_uuid(),
  technician_id uuid not null
    references public.technicians (id) on delete cascade,
  requested_by uuid not null
    references public.profiles (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  -- The proposed bio. `description_changed` separates "leave it" from
  -- "clear it" (new_description null with the flag set).
  description_changed boolean not null default false,
  new_description text,
  -- The proposed phone, in the same stored form as technicians.phone.
  phone_changed boolean not null default false,
  new_phone text,
  -- The proposed photo: keep the current one, replace it with the uploaded
  -- file at new_photo_path, or remove it.
  photo_change text not null default 'none'
    check (photo_change in ('none', 'replace', 'remove')),
  new_photo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  constraint technician_change_requests_description_check check (
    (description_changed
      and (new_description is null
        or (new_description = btrim(new_description)
          and char_length(new_description) between 1 and 1000)))
    or (not description_changed and new_description is null)
  ),
  constraint technician_change_requests_phone_check check (
    (phone_changed and new_phone ~ '^01[0125][0-9]{8}$')
    or (not phone_changed and new_phone is null)
  ),
  constraint technician_change_requests_photo_check check (
    (photo_change = 'replace'
      and new_photo_path ~ ('^' || technician_id::text
        || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'))
    or (photo_change in ('none', 'remove') and new_photo_path is null)
  ),
  -- A request must actually propose something.
  constraint technician_change_requests_not_empty_check check (
    description_changed or phone_changed or photo_change <> 'none'
  ),
  constraint technician_change_requests_review_check check (
    (status = 'pending' and reviewed_by is null and reviewed_at is null)
    or (status in ('approved', 'rejected') and reviewed_at is not null)
  )
);

comment on table public.technician_change_requests is
  'A linked technician''s proposed photo/bio/phone change, pending the owner''s approval. One pending request per technician; only the owner reviews, via the approve/reject RPCs.';

-- One open proposal per technician: editing again updates it in place.
create unique index technician_change_requests_one_pending_idx
  on public.technician_change_requests (technician_id)
  where status = 'pending';

-- The owner's notification list: pending first, oldest first.
create index technician_change_requests_pending_idx
  on public.technician_change_requests (created_at)
  where status = 'pending';

create trigger technician_change_requests_set_updated_at
  before update on public.technician_change_requests
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Privileges: start from nothing, grant exactly what is needed, then let RLS
-- decide which rows. The status and review columns are never writable
-- through the API: they change only inside the owner RPCs.
-- ---------------------------------------------------------------------------
alter table public.technician_change_requests enable row level security;

revoke all on table public.technician_change_requests from public, anon, authenticated;

grant select on table public.technician_change_requests to authenticated;
grant insert (technician_id, requested_by, description_changed, new_description,
              phone_changed, new_phone, photo_change, new_photo_path),
      update (description_changed, new_description,
              phone_changed, new_phone, photo_change, new_photo_path),
      delete
  on table public.technician_change_requests to authenticated;

-- Server-side administration only (this key bypasses RLS). The app never uses it.
grant select, insert, update, delete
  on table public.technician_change_requests to service_role;

-- The technician reads, creates, edits and withdraws only their own pending
-- request, on the record linked to their account. The exists() subquery runs
-- under technicians RLS, where the self-select policy matches their row.
create policy technician_change_requests_technician_select
  on public.technician_change_requests
  for select to authenticated
  using (
    requested_by = (select auth.uid())
    and (select private.is_active_technician())
    and exists (
      select 1 from public.technicians
      where technicians.id = technician_change_requests.technician_id
        and technicians.profile_id = (select auth.uid())
    )
  );

create policy technician_change_requests_technician_insert
  on public.technician_change_requests
  for insert to authenticated
  with check (
    requested_by = (select auth.uid())
    and (select private.is_active_technician())
    and exists (
      select 1 from public.technicians
      where technicians.id = technician_change_requests.technician_id
        and technicians.profile_id = (select auth.uid())
    )
  );

create policy technician_change_requests_technician_update
  on public.technician_change_requests
  for update to authenticated
  using (
    status = 'pending'
    and requested_by = (select auth.uid())
    and (select private.is_active_technician())
    and exists (
      select 1 from public.technicians
      where technicians.id = technician_change_requests.technician_id
        and technicians.profile_id = (select auth.uid())
    )
  )
  with check (
    requested_by = (select auth.uid())
    and (select private.is_active_technician())
    and exists (
      select 1 from public.technicians
      where technicians.id = technician_change_requests.technician_id
        and technicians.profile_id = (select auth.uid())
    )
  );

create policy technician_change_requests_technician_delete
  on public.technician_change_requests
  for delete to authenticated
  using (
    status = 'pending'
    and requested_by = (select auth.uid())
    and (select private.is_active_technician())
    and exists (
      select 1 from public.technicians
      where technicians.id = technician_change_requests.technician_id
        and technicians.profile_id = (select auth.uid())
    )
  );

-- The owner reads every request (the notification bell). Reviewing is not a
-- table write: it goes through the RPCs below, so there is deliberately no
-- owner insert/update/delete policy.
create policy technician_change_requests_owner_select
  on public.technician_change_requests
  for select to authenticated
  using ((select private.is_active_owner()));

-- ---------------------------------------------------------------------------
-- Close the direct self-edit path. From here a technician never writes
-- public.technicians through the API: proposals wait for the owner above,
-- and name/specialties/areas belong to the shop.
-- ---------------------------------------------------------------------------
drop policy technicians_technician_update_self on public.technicians;

comment on table public.technicians is
  'Technicians directory. Visitors see published, active rows only; an active admin manages all rows; a linked technician reads their own row and proposes photo/bio/phone changes for the owner to approve (technician_change_requests).';

-- Second line of defence behind the dropped policy: through the API, anyone
-- who is not an active admin (owner included) may change no column at all.
-- The approval RPC runs as the function owner, not as 'authenticated', so
-- applying an approved proposal still works there. Deliberately SECURITY
-- INVOKER, so current_user is the caller.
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
      or new.created_at is distinct from old.created_at
    )
  then
    raise exception 'technician_columns_protected' using errcode = '42501';
  end if;
  return new;
end
$$;

-- ---------------------------------------------------------------------------
-- Review RPCs. Owner only, pending only, one transaction each: the proposal
-- is applied (or not) and marked reviewed together, so the record and the
-- request can never disagree. Each returns the photo file the decision made
-- obsolete, for the app to remove from Storage; null when there is none.
-- ---------------------------------------------------------------------------
create function public.approve_technician_change(request_id uuid)
returns table (
  technician_id uuid,
  obsolete_photo_path text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  req public.technician_change_requests%rowtype;
  previous_photo text;
begin
  if not (select private.is_active_owner()) then
    raise exception 'owner_required' using errcode = '42501';
  end if;

  select * into req
  from public.technician_change_requests r
  where r.id = request_id
  for update;

  if not found then
    raise exception 'change_request_not_found' using errcode = 'P0002';
  end if;
  if req.status <> 'pending' then
    raise exception 'change_request_not_pending' using errcode = '23505';
  end if;

  select t.photo_path into previous_photo
  from public.technicians t
  where t.id = req.technician_id
  for update;

  if not found then
    raise exception 'change_request_not_found' using errcode = 'P0002';
  end if;

  update public.technicians t
  set
    description = case when req.description_changed
      then req.new_description else t.description end,
    phone = case when req.phone_changed
      then req.new_phone else t.phone end,
    photo_path = case req.photo_change
      when 'replace' then req.new_photo_path
      when 'remove' then null
      else t.photo_path end
  where t.id = req.technician_id;

  update public.technician_change_requests r
  set status = 'approved',
      reviewed_by = (select auth.uid()),
      reviewed_at = now()
  where r.id = req.id;

  -- The previous file is obsolete only when the photo actually changed.
  return query select
    req.technician_id,
    case
      when req.photo_change in ('replace', 'remove')
        and previous_photo is not null
        and previous_photo is distinct from req.new_photo_path
      then previous_photo
      else null
    end;
end
$$;

create function public.reject_technician_change(request_id uuid)
returns table (
  technician_id uuid,
  obsolete_photo_path text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  req public.technician_change_requests%rowtype;
begin
  if not (select private.is_active_owner()) then
    raise exception 'owner_required' using errcode = '42501';
  end if;

  select * into req
  from public.technician_change_requests r
  where r.id = request_id
  for update;

  if not found then
    raise exception 'change_request_not_found' using errcode = 'P0002';
  end if;
  if req.status <> 'pending' then
    raise exception 'change_request_not_pending' using errcode = '23505';
  end if;

  update public.technician_change_requests r
  set status = 'rejected',
      reviewed_by = (select auth.uid()),
      reviewed_at = now()
  where r.id = req.id;

  -- The proposed file (if any) is the obsolete one; the record is untouched.
  return query select req.technician_id, req.new_photo_path;
end
$$;

revoke all on function public.approve_technician_change(uuid) from public, anon;
revoke all on function public.reject_technician_change(uuid) from public, anon;
grant execute on function public.approve_technician_change(uuid) to authenticated;
grant execute on function public.reject_technician_change(uuid) to authenticated;
