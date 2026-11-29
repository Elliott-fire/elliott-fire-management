-- Pin search_path for public invoker functions that currently inherit the
-- caller's search_path. SECURITY DEFINER functions are intentionally excluded:
-- they are already pinned individually and are reviewed separately.
-- These functions are ordinary trigger/validation helpers; public is their
-- application schema and pg_temp is explicitly last.
do $migration$
declare
  v_function record;
begin
  for v_function in
    select p.oid,
           format('%I.%I(%s)',
             n.nspname,
             p.proname,
             pg_get_function_identity_arguments(p.oid)
           ) as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef = false
      and p.proconfig is null
  loop
    execute format(
      'alter function %s set search_path = public, pg_temp',
      v_function.signature
    );
  end loop;
end;
$migration$;

-- Trigger functions are invoked by their owning triggers, not by PostgREST.
-- Remove direct client EXECUTE grants from all public trigger helpers. This
-- includes event-trigger functions such as rls_auto_enable().
do $privileges$
declare
  v_function record;
begin
  for v_function in
    select distinct p.oid,
           format('%I.%I(%s)',
             n.nspname,
             p.proname,
             pg_get_function_identity_arguments(p.oid)
           ) as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and (
        exists (select 1 from pg_trigger t where t.tgfoid = p.oid and not t.tgisinternal)
        or exists (select 1 from pg_event_trigger et where et.evtfoid = p.oid)
      )
  loop
    execute format(
      'revoke execute on function %s from public, anon, authenticated',
      v_function.signature
    );
  end loop;
end;
$privileges$;
