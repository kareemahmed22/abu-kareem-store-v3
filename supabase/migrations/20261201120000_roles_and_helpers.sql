-- Phase 03: role type and internal helpers.

-- `private` is not exposed through the Data API.
create schema if not exists private;
revoke all on schema private from public;

create type public.app_role as enum ('admin', 'staff', 'technician', 'customer');

-- Trims, shortens and nulls blank names so they satisfy the table constraint.
create function private.clean_full_name(raw_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(btrim(left(btrim(raw_name), 100)), '')
$$;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

revoke all on function private.clean_full_name(text) from public;
revoke all on function private.set_updated_at() from public;
