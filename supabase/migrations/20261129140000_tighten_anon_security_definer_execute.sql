-- Tighten the anonymous execution surface for SECURITY DEFINER functions.
--
-- The public registration flow intentionally exposes only these two RPCs:
--   * validate_department_registration_candidate(email, registration_code)
--   * register_department_member_account(email, registration_code, password)
--
-- All other SECURITY DEFINER functions that were executable by anon are
-- internal helpers, authenticated application operations, or trigger
-- functions. Remove inherited PUBLIC and direct anon EXECUTE while preserving
-- the effective authenticated/service_role access that existed before this
-- migration. PostgreSQL trigger invocation does not require the caller to have
-- EXECUTE on the trigger function, so trigger behavior is unchanged.

do $migration$
declare
  item record;
  keep_authenticated boolean;
  keep_service_role boolean;
begin
  for item in
    select p.oid, p.oid::regprocedure as signature, p.proname,
           pg_get_function_identity_arguments(p.oid) as identity_args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef
      and p.prokind = 'f'
      and has_function_privilege('anon', p.oid, 'EXECUTE')
      and not (
        (p.proname = 'register_department_member_account'
          and pg_get_function_identity_arguments(p.oid) = 'p_email text, p_registration_code text, p_password text')
        or
        (p.proname = 'validate_department_registration_candidate'
          and pg_get_function_identity_arguments(p.oid) = 'p_email text, p_registration_code text')
      )
  loop
    keep_authenticated := has_function_privilege('authenticated', item.oid, 'EXECUTE');
    keep_service_role := has_function_privilege('service_role', item.oid, 'EXECUTE');

    execute format('revoke execute on function %s from public, anon', item.signature);

    if keep_authenticated then
      execute format('grant execute on function %s to authenticated', item.signature);
    end if;

    if keep_service_role then
      execute format('grant execute on function %s to service_role', item.signature);
    end if;
  end loop;
end;
$migration$;

do $verify$
declare
  remaining text;
begin
  select string_agg(p.oid::regprocedure::text, ', ' order by p.oid::regprocedure::text)
    into remaining
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prosecdef
    and p.prokind = 'f'
    and has_function_privilege('anon', p.oid, 'EXECUTE')
    and not (
      (p.proname = 'register_department_member_account'
        and pg_get_function_identity_arguments(p.oid) = 'p_email text, p_registration_code text, p_password text')
      or
      (p.proname = 'validate_department_registration_candidate'
        and pg_get_function_identity_arguments(p.oid) = 'p_email text, p_registration_code text')
    );

  if remaining is not null then
    raise exception 'Unexpected anonymous SECURITY DEFINER EXECUTE grants remain: %', remaining;
  end if;
end;
$verify$;
