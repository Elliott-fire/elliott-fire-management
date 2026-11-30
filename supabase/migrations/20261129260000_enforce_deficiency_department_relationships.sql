-- Enforce that every deficiency and every linked record belongs to one department.
-- This is especially important for members who legitimately belong to multiple
-- departments: membership in both departments must never permit cross-linked rows.

create or replace function public.enforce_deficiency_department_relationships()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  if new.department_id is null then
    raise exception 'A deficiency must belong to a department.' using errcode = '23514';
  end if;

  if new.apparatus_id is not null and not exists (
    select 1 from public.apparatus x where x.id = new.apparatus_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency apparatus must belong to the selected department.' using errcode = '23514'; end if;

  if new.asset_id is not null and not exists (
    select 1 from public.assets x where x.id = new.asset_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency asset must belong to the selected department.' using errcode = '23514'; end if;

  if new.fire_hose_id is not null and not exists (
    select 1 from public.fire_hose x where x.id = new.fire_hose_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency fire hose must belong to the selected department.' using errcode = '23514'; end if;

  if new.scba_cylinder_id is not null and not exists (
    select 1 from public.scba_cylinders x where x.id = new.scba_cylinder_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency SCBA cylinder must belong to the selected department.' using errcode = '23514'; end if;

  if new.scba_pack_id is not null and not exists (
    select 1 from public.scba_packs x where x.id = new.scba_pack_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency SCBA pack must belong to the selected department.' using errcode = '23514'; end if;

  if new.portable_radio_id is not null and not exists (
    select 1 from public.portable_radios x where x.id = new.portable_radio_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency portable radio must belong to the selected department.' using errcode = '23514'; end if;

  if new.portable_radio_mic_id is not null and not exists (
    select 1 from public.portable_radio_mics x where x.id = new.portable_radio_mic_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency radio microphone must belong to the selected department.' using errcode = '23514'; end if;

  if new.thermal_imaging_camera_id is not null and not exists (
    select 1 from public.thermal_imaging_cameras x where x.id = new.thermal_imaging_camera_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency thermal imaging camera must belong to the selected department.' using errcode = '23514'; end if;

  if new.gas_monitor_id is not null and not exists (
    select 1 from public.gas_monitors x where x.id = new.gas_monitor_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency gas monitor must belong to the selected department.' using errcode = '23514'; end if;

  if new.battery_id is not null and not exists (
    select 1 from public.batteries x where x.id = new.battery_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency battery must belong to the selected department.' using errcode = '23514'; end if;

  if new.pie_equipment_id is not null and not exists (
    select 1 from public.pie_equipment x where x.id = new.pie_equipment_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency PIE equipment must belong to the selected department.' using errcode = '23514'; end if;

  if new.ground_ladder_id is not null and not exists (
    select 1 from public.ground_ladders x where x.id = new.ground_ladder_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency ground ladder must belong to the selected department.' using errcode = '23514'; end if;

  if new.ems_equipment_id is not null and not exists (
    select 1 from public.ems_equipment x where x.id = new.ems_equipment_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency EMS equipment must belong to the selected department.' using errcode = '23514'; end if;

  if new.ppe_item_id is not null and not exists (
    select 1 from public.ppe_items x where x.id = new.ppe_item_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency PPE item must belong to the selected department.' using errcode = '23514'; end if;

  if new.rope_item_id is not null and not exists (
    select 1 from public.rope_items x where x.id = new.rope_item_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency rope item must belong to the selected department.' using errcode = '23514'; end if;

  if new.fire_extinguisher_id is not null and not exists (
    select 1 from public.fire_extinguishers x where x.id = new.fire_extinguisher_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency fire extinguisher must belong to the selected department.' using errcode = '23514'; end if;

  if new.misc_fire_equipment_id is not null and not exists (
    select 1 from public.misc_fire_equipment x where x.id = new.misc_fire_equipment_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency equipment must belong to the selected department.' using errcode = '23514'; end if;

  if new.pager_id is not null and not exists (
    select 1 from public.pagers x where x.id = new.pager_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency pager must belong to the selected department.' using errcode = '23514'; end if;

  if new.inspection_id is not null and not exists (
    select 1 from public.apparatus_inspections x where x.id = new.inspection_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency inspection must belong to the selected department.' using errcode = '23514'; end if;

  if new.check_session_id is not null and not exists (
    select 1 from public.apparatus_check_sessions x where x.id = new.check_session_id and x.department_id = new.department_id
  ) then raise exception 'Deficiency check session must belong to the selected department.' using errcode = '23514'; end if;

  if new.scba_hydro_result_id is not null and not exists (
    select 1 from public.scba_hydro_results x
    where x.id = new.scba_hydro_result_id
      and x.department_id = new.department_id
      and x.cylinder_id = new.scba_cylinder_id
  ) then raise exception 'Deficiency hydrostatic result must belong to the selected department and cylinder.' using errcode = '23514'; end if;

  if new.reported_by is not null and not exists (
    select 1 from public.members x where x.id = new.reported_by and x.department_id = new.department_id
  ) then raise exception 'Deficiency reporter must belong to the selected department.' using errcode = '23514'; end if;

  if new.assigned_to is not null and not exists (
    select 1 from public.members x where x.id = new.assigned_to and x.department_id = new.department_id
  ) then raise exception 'Deficiency assignee must belong to the selected department.' using errcode = '23514'; end if;

  if new.resolved_by is not null and not exists (
    select 1 from public.members x where x.id = new.resolved_by and x.department_id = new.department_id
  ) then raise exception 'Deficiency resolver must belong to the selected department.' using errcode = '23514'; end if;

  return new;
end;
$function$;

revoke all on function public.enforce_deficiency_department_relationships() from public, anon, authenticated;

drop trigger if exists trg_enforce_deficiency_department_relationships on public.deficiencies;
create trigger trg_enforce_deficiency_department_relationships
before insert or update of
  department_id, apparatus_id, asset_id, fire_hose_id, scba_cylinder_id, scba_pack_id,
  portable_radio_id, portable_radio_mic_id, thermal_imaging_camera_id, gas_monitor_id,
  battery_id, pie_equipment_id, ground_ladder_id, ems_equipment_id, ppe_item_id,
  rope_item_id, fire_extinguisher_id, misc_fire_equipment_id, pager_id, inspection_id,
  check_session_id, scba_hydro_result_id, reported_by, assigned_to, resolved_by
on public.deficiencies
for each row execute function public.enforce_deficiency_department_relationships();
