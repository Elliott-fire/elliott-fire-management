-- Keep replacement follow-up rows aligned with inspection history deletion.
create or replace function public.cleanup_ems_container_replacement_action()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  delete from public.ems_container_replacement_actions
  where result_id = old.id
    and department_id = old.department_id;
  return old;
end;
$function$;

drop trigger if exists drug_box_replacement_action_cleanup on public.drug_box_checklist_results;
create trigger drug_box_replacement_action_cleanup
  after delete on public.drug_box_checklist_results
  for each row execute function public.cleanup_ems_container_replacement_action();

drop trigger if exists pediatric_bag_replacement_action_cleanup on public.pediatric_bag_checklist_results;
create trigger pediatric_bag_replacement_action_cleanup
  after delete on public.pediatric_bag_checklist_results
  for each row execute function public.cleanup_ems_container_replacement_action();

-- One replacement event resolves every outstanding inspection finding tied to
-- the same physical container assignment, while each inspection remains immutable.
create or replace function public.record_ems_container_inspection_replacement(
  p_action_id uuid,
  p_new_expiration_date date
)
returns table (action_id uuid, replacement_id uuid, new_batch_id uuid, replaced_at timestamptz)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_action public.ems_container_replacement_actions%rowtype;
  v_assignment public.ems_container_item_batches%rowtype;
  v_member uuid;
  v_replacement record;
  v_now timestamptz := now();
begin
  if auth.uid() is null then raise exception 'Unauthorized.'; end if;
  if p_new_expiration_date is null or p_new_expiration_date < current_date then
    raise exception 'Enter a replacement expiration date that is today or later.';
  end if;

  select * into v_action
    from public.ems_container_replacement_actions
    where id = p_action_id
    for update;
  if not found then raise exception 'Expired inspection item not found.'; end if;
  if v_action.status = 'replaced' then raise exception 'A replacement has already been recorded for this item.'; end if;
  if v_action.assignment_id is null then raise exception 'This item has no assigned supply batch to replace. Update its container inventory assignment first.'; end if;

  select m.id into v_member
    from public.auth_user_department_memberships x
    join public.members m on m.id = x.member_id
    where x.auth_user_id = auth.uid()
      and x.department_id = v_action.department_id
      and m.active = true
    order by m.id limit 1;
  if v_member is null then raise exception 'This item does not belong to your department.'; end if;
  if not coalesce(public.member_has_app_permission(v_action.department_id, 'inventory_management'), false) then
    raise exception 'You do not have permission to manage EMS inventory.';
  end if;

  select * into v_assignment
    from public.ems_container_item_batches
    where id = v_action.assignment_id
      and department_id = v_action.department_id
      and container_type = v_action.container_type
      and container_id = v_action.container_id
    for update;
  if not found or v_assignment.quantity_on_hand <= 0 then
    raise exception 'The original container assignment is no longer available. Review the container inventory before recording replacement.';
  end if;

  select * into v_replacement
    from public.replace_ems_container_item_batch(
      v_assignment.id,
      v_assignment.quantity_on_hand,
      p_new_expiration_date,
      null,
      'Replacement recorded from completed EMS container inspection'
    );

  update public.ems_container_replacement_actions
    set status = 'replaced',
        replacement_id = v_replacement.replacement_id,
        new_batch_id = v_replacement.new_batch_id,
        replacement_expiration_date = p_new_expiration_date,
        replaced_at = v_now,
        replaced_by_member_id = v_member,
        updated_at = v_now
    where department_id = v_action.department_id
      and assignment_id = v_action.assignment_id
      and status = 'outstanding';

  return query select v_action.id, v_replacement.replacement_id, v_replacement.new_batch_id, v_now;
end;
$function$;

revoke all on function public.cleanup_ems_container_replacement_action() from public, anon;
