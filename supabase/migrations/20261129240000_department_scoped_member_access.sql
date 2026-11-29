-- Department-specific resolver required by all row-scoped policies below.
create or replace function public.resolve_requesting_member_access_context(p_department_id uuid)
returns table(member_id uuid,department_id uuid,role text,special_permissions_enabled boolean)
language sql stable security definer
set search_path = public, pg_temp
as $function$
  select m.id,m.department_id,lower(coalesce(m.role,'')),coalesce(m.special_permissions_enabled,false)
  from public.members m
  where m.department_id=p_department_id
    and coalesce(m.active,false)=true
    and (
      (auth.uid() is not null and m.auth_user_id=auth.uid())
      or (auth.uid() is null and lower(m.email)=lower(coalesce(auth.email(),'')))
    )
  order by case when auth.uid() is not null and m.auth_user_id=auth.uid() then 0 else 1 end,m.id
  limit 1;
$function$;
revoke all on function public.resolve_requesting_member_access_context(uuid) from public,anon;
grant execute on function public.resolve_requesting_member_access_context(uuid) to authenticated;

-- Resolve deficiency access against the row's own department, not the
-- caller's first membership. The department-aware resolver requires an
-- active membership.
create or replace function public.can_edit_deficiency_row(
  p_apparatus_id uuid,p_fire_hose_id uuid,p_scba_cylinder_id uuid,p_scba_pack_id uuid,
  p_pie_equipment_id uuid,p_ems_equipment_id uuid,p_ppe_item_id uuid,p_rope_item_id uuid,
  p_fire_extinguisher_id uuid,p_misc_fire_equipment_id uuid,p_gas_monitor_id uuid,
  p_battery_id uuid,p_thermal_imaging_camera_id uuid,p_ground_ladder_id uuid,p_reported_by uuid
)
returns boolean language plpgsql stable security definer
set search_path = public, pg_temp
as $function$
declare v_department_id uuid; v_member_id uuid;
begin
  v_department_id := public.resolve_deficiency_department_id_from_links(
    p_apparatus_id,p_fire_hose_id,p_scba_cylinder_id,p_scba_pack_id,p_pie_equipment_id,
    p_ems_equipment_id,p_ppe_item_id,p_rope_item_id,p_fire_extinguisher_id,
    p_misc_fire_equipment_id,p_gas_monitor_id,p_battery_id,p_thermal_imaging_camera_id,
    p_ground_ladder_id,p_reported_by
  );
  if v_department_id is null then return false; end if;
  select ctx.member_id into v_member_id
  from public.resolve_requesting_member_access_context(v_department_id) ctx limit 1;
  if v_member_id is null then return false; end if;
  if p_reported_by=v_member_id then return true; end if;
  return public.member_has_app_permission(v_department_id,'deficiency_edit_any')
    or public.member_has_app_permission(v_department_id,'deficiency_management');
end;
$function$;

create or replace function public.can_resolve_deficiency_row(
  p_apparatus_id uuid,p_fire_hose_id uuid,p_scba_cylinder_id uuid,p_scba_pack_id uuid,
  p_pie_equipment_id uuid,p_ems_equipment_id uuid,p_ppe_item_id uuid,p_rope_item_id uuid,
  p_fire_extinguisher_id uuid,p_misc_fire_equipment_id uuid,p_gas_monitor_id uuid,
  p_battery_id uuid,p_thermal_imaging_camera_id uuid,p_ground_ladder_id uuid,p_reported_by uuid
)
returns boolean language plpgsql stable security definer
set search_path = public, pg_temp
as $function$
declare v_department_id uuid; v_member_id uuid; v_restrict_resolution boolean;
begin
  v_department_id := public.resolve_deficiency_department_id_from_links(
    p_apparatus_id,p_fire_hose_id,p_scba_cylinder_id,p_scba_pack_id,p_pie_equipment_id,
    p_ems_equipment_id,p_ppe_item_id,p_rope_item_id,p_fire_extinguisher_id,
    p_misc_fire_equipment_id,p_gas_monitor_id,p_battery_id,p_thermal_imaging_camera_id,
    p_ground_ladder_id,p_reported_by
  );
  if v_department_id is null then return false; end if;
  select ctx.member_id into v_member_id
  from public.resolve_requesting_member_access_context(v_department_id) ctx limit 1;
  if v_member_id is null then return false; end if;
  select coalesce(d.restrict_deficiency_resolution,false) into v_restrict_resolution
  from public.departments d where d.id=v_department_id;
  if not coalesce(v_restrict_resolution,false) then return true; end if;
  return public.member_has_app_permission(v_department_id,'deficiency_resolve')
    or public.member_has_app_permission(v_department_id,'deficiency_management');
end;
$function$;

create or replace function public.can_view_deficiency_row(
  p_apparatus_id uuid,p_fire_hose_id uuid,p_scba_cylinder_id uuid,p_scba_pack_id uuid,
  p_pie_equipment_id uuid,p_ems_equipment_id uuid,p_ppe_item_id uuid,p_rope_item_id uuid,
  p_fire_extinguisher_id uuid,p_misc_fire_equipment_id uuid,p_gas_monitor_id uuid,
  p_battery_id uuid,p_thermal_imaging_camera_id uuid,p_ground_ladder_id uuid,p_reported_by uuid
)
returns boolean language plpgsql stable security definer
set search_path = public, pg_temp
as $function$
declare v_department_id uuid;
begin
  v_department_id := public.resolve_deficiency_department_id_from_links(
    p_apparatus_id,p_fire_hose_id,p_scba_cylinder_id,p_scba_pack_id,p_pie_equipment_id,
    p_ems_equipment_id,p_ppe_item_id,p_rope_item_id,p_fire_extinguisher_id,
    p_misc_fire_equipment_id,p_gas_monitor_id,p_battery_id,p_thermal_imaging_camera_id,
    p_ground_ladder_id,p_reported_by
  );
  if v_department_id is null then return false; end if;
  return exists (
    select 1 from public.resolve_requesting_member_access_context(v_department_id) ctx
    where ctx.department_id=v_department_id
  );
end;
$function$;

drop policy if exists deficiencies_insert_by_department_member on public.deficiencies;
create policy deficiencies_insert_by_department_member
on public.deficiencies for insert to authenticated
with check (
  reported_by=(select ctx.member_id
    from public.resolve_requesting_member_access_context(department_id) ctx limit 1)
  and public.can_view_deficiency_row(
    apparatus_id,fire_hose_id,scba_cylinder_id,scba_pack_id,pie_equipment_id,
    ems_equipment_id,ppe_item_id,rope_item_id,fire_extinguisher_id,
    misc_fire_equipment_id,gas_monitor_id,battery_id,thermal_imaging_camera_id,
    ground_ladder_id,reported_by
  )
);

drop policy if exists member_app_permissions_select_by_department on public.member_app_permissions;
create policy member_app_permissions_select_by_department
on public.member_app_permissions for select to authenticated
using (
  exists (
    select 1 from public.resolve_requesting_member_access_context(department_id) ctx
    where ctx.department_id=member_app_permissions.department_id
  )
);

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own
on public.notifications for select to authenticated
using (
  exists (
    select 1 from public.members m
    where m.id=notifications.member_id
      and m.department_id=notifications.department_id
      and m.active=true and m.auth_user_id=auth.uid()
  )
);

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own
on public.notifications for update to authenticated
using (
  exists (
    select 1 from public.members m
    where m.id=notifications.member_id
      and m.department_id=notifications.department_id
      and m.active=true and m.auth_user_id=auth.uid()
  )
)
with check (
  exists (
    select 1 from public.members m
    where m.id=notifications.member_id
      and m.department_id=notifications.department_id
      and m.active=true and m.auth_user_id=auth.uid()
  )
);

create or replace function public.regenerate_department_registration_code(p_department_id uuid)
returns table(registration_code text,code_version integer)
language plpgsql security definer
set search_path = public, extensions, pg_temp
as $function$
declare
  v_requester_member_id uuid;
  v_department_name text;
  v_next_version integer;
  v_code text;
begin
  select ctx.member_id into v_requester_member_id
  from public.resolve_requesting_member_access_context(p_department_id) ctx limit 1;
  if v_requester_member_id is null then
    raise exception 'Unauthorized: requester membership not found.';
  end if;
  if not exists (
    select 1 from public.members m
    where m.id=v_requester_member_id and m.department_id=p_department_id
      and lower(coalesce(m.role,''))='administrator'
  ) then
    raise exception 'Forbidden: administrator access is required to regenerate the department registration code.';
  end if;
  select d.name into v_department_name from public.departments d where d.id=p_department_id;
  if v_department_name is null then raise exception 'Validation error: department not found.'; end if;
  select coalesce(drc.code_version,0)+1 into v_next_version
  from public.department_registration_codes drc where drc.department_id=p_department_id;
  v_code := public.build_department_registration_code(v_department_name);
  insert into public.department_registration_codes (
    department_id,code_hash,code_version,code_last4,generated_at,generated_by
  ) values (
    p_department_id,encode(extensions.digest(lower(v_code),'sha256'),'hex'),
    coalesce(v_next_version,1),right(v_code,4),now(),v_requester_member_id
  )
  on conflict (department_id) do update
  set code_hash=excluded.code_hash,code_version=excluded.code_version,
      code_last4=excluded.code_last4,generated_at=excluded.generated_at,
      generated_by=excluded.generated_by;
  return query select v_code::text,coalesce(v_next_version,1);
end;
$function$;

revoke execute on function public.resolve_requesting_member_access_context() from public,anon,authenticated;
revoke execute on function public.create_department_member(text,text,text,text,text,boolean,boolean,text[]) from public,anon,authenticated;
revoke execute on function public.create_department_member(text,text,text,text,text,boolean,boolean,text[],date,date) from public,anon,authenticated;
revoke execute on function public.update_department_member(uuid,text,text,text,text,text,boolean,boolean,text[]) from public,anon,authenticated;
revoke execute on function public.update_department_member(uuid,text,text,text,text,text,boolean,boolean,text[],date,date) from public,anon,authenticated;
revoke execute on function public.update_department_member_role(uuid,uuid) from public,anon,authenticated;
