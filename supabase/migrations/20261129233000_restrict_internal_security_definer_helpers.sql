-- These helpers are intended for triggers or maintenance RLS checks, not direct
-- client RPC calls. Trigger functions execute as their owner and retain access.
revoke execute on function public.recompute_auth_user_department_membership_for_member(uuid) from authenticated;
revoke execute on function public.resolve_deficiency_department_id_from_links(
  uuid,uuid,uuid,uuid,uuid,uuid,uuid,uuid,uuid,uuid,uuid,uuid,uuid,uuid,uuid
) from authenticated;

-- This helper is called by maintenance INSERT/UPDATE RLS policies. Require the
-- same maintenance permission inside the SECURITY DEFINER function so it
-- cannot be used as a cross-department relationship-probing RPC.
create or replace function public.maintenance_record_parent_integrity(
  p_department_id uuid,
  p_apparatus_id uuid,
  p_deficiency_id uuid,
  p_completed_by uuid
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select
    auth.uid() is not null
    and public.member_has_app_permission(p_department_id, 'maintenance_management')
    and exists (
      select 1
      from public.apparatus a
      where a.id = p_apparatus_id
        and a.department_id = p_department_id
    )
    and (
      p_deficiency_id is null
      or exists (
        select 1
        from public.deficiencies d
        where d.id = p_deficiency_id
          and d.department_id = p_department_id
      )
    )
    and (
      p_completed_by is null
      or exists (
        select 1
        from public.members m
        where m.id = p_completed_by
          and m.department_id = p_department_id
      )
    );
$function$;
