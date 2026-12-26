-- Make ONE existing, confirmed account the first admin.
--
-- Run manually in the Supabase SQL Editor, after the migrations and after you
-- created the account in Authentication > Users (with "Auto Confirm User").
-- Replace the email below, run once, then discard your edited copy.
-- This is not a migration and must never be run automatically.

do $$
declare
  target_email constant text := 'REPLACE_WITH_ADMIN_EMAIL';
  target_id uuid;
begin
  select id into target_id
  from auth.users
  where lower(email) = lower(btrim(target_email))
    and email_confirmed_at is not null;

  if target_id is null then
    raise exception 'No confirmed account found for that email. Nothing changed.';
  end if;

  if exists (
    select 1 from public.profiles
    where role = 'admin' and is_active and id <> target_id
  ) then
    raise exception 'An active admin already exists. Nothing changed.';
  end if;

  insert into public.profiles (id, role, is_active)
  values (target_id, 'admin', true)
  on conflict (id) do update set role = 'admin', is_active = true;

  raise notice 'Admin role granted to user %', target_id;
end
$$;
