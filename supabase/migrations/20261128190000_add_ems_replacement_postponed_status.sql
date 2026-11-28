alter table public.ems_container_replacement_actions
  drop constraint if exists ems_container_replacement_actions_status_check;

alter table public.ems_container_replacement_actions
  add constraint ems_container_replacement_actions_status_check
  check (status = any (array['outstanding'::text, 'postponed'::text, 'replaced'::text]));

create or replace function public.postpone_ems_container_replacement_actions(p_inspection_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_department_id uuid;
  v_member uuid;
  v_count integer;
begin
  if auth.uid() is null then raise exception 'Unauthorized.'; end if;

  select a.department_id into v_department_id
  from public.ems_container_replacement_actions a
  where a.inspection_id = p_inspection_id
  limit 1;

  if v_department_id is null then
    return 0;
  end if;

  select m.id into v_member
  from public.auth_user_department_memberships x
  join public.members m on m.id = x.member_id
  where x.auth_user_id = auth.uid()
    and x.department_id = v_department_id
    and m.active = true
  order by m.id limit 1;

  if v_member is null then raise exception 'This inspection does not belong to your department.'; end if;
  if not coalesce(public.member_has_app_permission(v_department_id, 'inventory_management'), false) then
    raise exception 'You do not have permission to manage EMS inventory.';
  end if;

  update public.ems_container_replacement_actions
  set status = 'postponed', updated_at = now()
  where inspection_id = p_inspection_id
    and department_id = v_department_id
    and status = 'outstanding';

  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;

revoke all on function public.postpone_ems_container_replacement_actions(uuid) from public;
grant execute on function public.postpone_ems_container_replacement_actions(uuid) to authenticated;
