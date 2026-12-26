-- Owner role, step 1 of 2.
--
-- A new enum value cannot be used in the transaction that adds it, so this
-- migration contains only the ALTER TYPE. Everything that mentions 'owner'
-- lives in the next migration.
alter type public.app_role add value 'owner' before 'admin';
