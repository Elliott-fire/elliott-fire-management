-- The legacy no-argument membership resolver is used by deficiency,
-- notifications, permission reads, and older personnel RPCs. It must never
-- resolve an inactive roster row as an authenticated member.
create or replace function public.resolve_requesting_member_access_context()
returns table (
  member_id uuid,
  department_id uuid,
  role text,
  special_permissions_enabled boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select
    m.id as member_id,
    m.department_id,
    lower(coalesce(m.role, '')) as role,
    coalesce(m.special_permissions_enabled, false) as special_permissions_enabled
  from public.members m
  where coalesce(m.active, false) = true
    and (
      (auth.uid() is not null and m.auth_user_id = auth.uid())
      or (auth.uid() is null and lower(m.email) = lower(coalesce(auth.email(), '')))
    )
  order by case when auth.uid() is not null and m.auth_user_id = auth.uid() then 0 else 1 end
  limit 1;
$function$;
