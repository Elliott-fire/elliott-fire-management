create or replace function public.reconcile_inventory_oos_after_deficiency_resolution(p_deficiency_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  d public.deficiencies%rowtype;
  v_status text;
  v_remaining integer;
  v_changed integer := 0;
begin
  if auth.uid() is not null and not public.can_resolve_deficiency(p_deficiency_id) then
    raise exception 'Forbidden: deficiency resolve permission is required.';
  end if;
  select * into d from public.deficiencies where id=p_deficiency_id;
  if not found then raise exception 'Deficiency not found.'; end if;
  select lower(coalesce(name,'')) into v_status from public.deficiency_statuses where id=d.status;
  if v_status not in ('resolved','closed') then raise exception 'Deficiency must be resolved before inventory reconciliation.'; end if;
  if not coalesce(d.marked_out_of_service,false) then return jsonb_build_object('status_changed',false,'reason','not_explicitly_marked_out_of_service'); end if;
  if d.fire_extinguisher_id is not null then
    select count(*) into v_remaining from public.deficiencies x left join public.deficiency_statuses s on s.id=x.status where x.fire_extinguisher_id=d.fire_extinguisher_id and x.id<>d.id and x.marked_out_of_service=true and lower(coalesce(s.name,'')) not in ('resolved','closed');
    if v_remaining=0 then update public.fire_extinguishers set status='Active' where id=d.fire_extinguisher_id and status='Out of Service'; get diagnostics v_changed=row_count; end if;
  end if;
  if d.misc_fire_equipment_id is not null then
    select count(*) into v_remaining from public.deficiencies x left join public.deficiency_statuses s on s.id=x.status where x.misc_fire_equipment_id=d.misc_fire_equipment_id and x.id<>d.id and x.marked_out_of_service=true and lower(coalesce(s.name,'')) not in ('resolved','closed');
    if v_remaining=0 then update public.misc_fire_equipment set status='Active' where id=d.misc_fire_equipment_id and status='Out of Service'; get diagnostics v_changed=row_count; end if;
  end if;
  if d.ppe_item_id is not null then
    select count(*) into v_remaining from public.deficiencies x left join public.deficiency_statuses s on s.id=x.status where x.ppe_item_id=d.ppe_item_id and x.id<>d.id and x.marked_out_of_service=true and lower(coalesce(s.name,'')) not in ('resolved','closed');
    if v_remaining=0 then update public.ppe_items set status='Active' where id=d.ppe_item_id and status='Out of Service'; get diagnostics v_changed=row_count; end if;
  end if;
  if d.rope_item_id is not null then
    select count(*) into v_remaining from public.deficiencies x left join public.deficiency_statuses s on s.id=x.status where x.rope_item_id=d.rope_item_id and x.id<>d.id and x.marked_out_of_service=true and lower(coalesce(s.name,'')) not in ('resolved','closed');
    if v_remaining=0 then update public.rope_items set status='Active' where id=d.rope_item_id and status='Out of Service'; get diagnostics v_changed=row_count; end if;
  end if;
  if d.portable_radio_id is not null then
    select count(*) into v_remaining from public.deficiencies x left join public.deficiency_statuses s on s.id=x.status where x.portable_radio_id=d.portable_radio_id and x.id<>d.id and x.marked_out_of_service=true and lower(coalesce(s.name,'')) not in ('resolved','closed');
    if v_remaining=0 then
      update public.portable_radios r set status=case when exists(select 1 from public.portable_radio_assignments a where a.portable_radio_id=r.id and a.ended_at is null) then 'In Service' else 'Unassigned' end where r.id=d.portable_radio_id and r.status='Out of Service';
      get diagnostics v_changed=row_count;
    end if;
  end if;
  return jsonb_build_object('status_changed',true,'reason','inventory_reconciled');
end;
$$;
revoke all on function public.reconcile_inventory_oos_after_deficiency_resolution(uuid) from public;
revoke all on function public.reconcile_inventory_oos_after_deficiency_resolution(uuid) from anon;
grant execute on function public.reconcile_inventory_oos_after_deficiency_resolution(uuid) to authenticated;