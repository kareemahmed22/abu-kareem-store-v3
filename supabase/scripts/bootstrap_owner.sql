-- Make ONE existing, confirmed account the shop owner.
--
-- Run manually in the Supabase SQL Editor, after both owner migrations
-- (20261226120000 and 20261226120100) and after the account exists in
-- Authentication > Users with a confirmed email. Replace the email below,
-- run once, then discard your edited copy. This is not a migration and
-- must never be run automatically.
--
-- The owner role is deliberately not grantable from the app: this script
-- (trusted SQL) is the only way to create or move ownership.

do $$
declare
  target_email constant text := 'REPLACE_WITH_OWNER_EMAIL';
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
    where role = 'owner' and is_active and id <> target_id
  ) then
    raise exception 'An active owner already exists. Nothing changed.';
  end if;

  insert into public.profiles (id, role, is_active)
  values (target_id, 'owner', true)
  on conflict (id) do update set role = 'owner', is_active = true;

  raise notice 'Owner role granted to user %', target_id;
end
$$;
