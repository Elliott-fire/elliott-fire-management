-- Anonymous users use the public registration RPCs, not direct table access.
-- Preserve the two intentionally public registration SECURITY DEFINER RPCs;
-- remove broad direct access to application tables and sequences.
revoke all privileges on all tables in schema public from anon;
revoke all privileges on all sequences in schema public from anon;

-- Supabase has defaults for both postgres- and supabase_admin-owned objects.
-- Remove anonymous grants from future objects as well; future public RPCs must
-- explicitly grant anon only when they are part of an approved public flow.
alter default privileges for role postgres in schema public
  revoke all on tables from anon;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon;

alter default privileges for role supabase_admin in schema public
  revoke all on tables from anon;
alter default privileges for role supabase_admin in schema public
  revoke all on sequences from anon;
alter default privileges for role supabase_admin in schema public
  revoke execute on functions from anon;

-- daily_checks is a legacy table, contains no rows, and is unused by the
-- current application. Retain it for the inspection_results FK, but close
-- its historical world-readable policy and all client access.
drop policy if exists "Enable read access for all users" on public.daily_checks;
revoke all privileges on public.daily_checks from anon, authenticated;
