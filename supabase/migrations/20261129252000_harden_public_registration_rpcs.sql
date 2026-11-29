-- The current signup flow uses Supabase Auth signUp plus
-- validate_department_registration_candidate(). The legacy direct-auth-user
-- creation RPC is not referenced by the current application and must not be
-- callable by anonymous or authenticated clients.
revoke execute on function public.register_department_member_account(text,text,text)
  from public, anon, authenticated;

-- Keep the public signup preflight, but do not return the roster member's
-- auth.users UUID to an unauthenticated caller. The app only needs member_id,
-- department_id, and already_linked.
create or replace function public.validate_department_registration_candidate(
  p_email text,
  p_registration_code text
)
returns table(
  member_id uuid,
  department_id uuid,
  department_name text,
  active boolean,
  auth_user_id uuid,
  already_linked boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_department record;
  v_email text;
begin
  v_email := lower(btrim(coalesce(p_email, '')));
  if v_email = '' then
    return;
  end if;

  select *
  into v_department
  from public.resolve_department_registration_code(p_registration_code)
  limit 1;

  if v_department.department_id is null then
    return;
  end if;

  return query
    select
      m.id as member_id,
      m.department_id,
      v_department.department_name,
      coalesce(m.active, false) as active,
      null::uuid as auth_user_id,
      m.auth_user_id is not null as already_linked
    from public.members m
    where m.department_id = v_department.department_id
      and lower(coalesce(m.email, '')) = v_email
      and coalesce(m.active, false) = true
    limit 1;
end;
$function$;

-- Signup is the only current client caller. Authenticated users join through
-- claim_department_membership_by_code() after signing in.
revoke execute on function public.validate_department_registration_candidate(text,text)
  from public, authenticated;
grant execute on function public.validate_department_registration_candidate(text,text)
  to anon;
