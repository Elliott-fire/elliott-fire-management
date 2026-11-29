-- inspection_results is a legacy table with no current application references
-- and intentionally has no client RLS policies. Remove stale direct grants.
revoke all on table public.inspection_results from anon, authenticated;
