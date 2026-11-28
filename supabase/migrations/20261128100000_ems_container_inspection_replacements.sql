-- Track expired EMS bag / drug-box inspection findings until a replacement
-- is recorded. Original inspection results and expiration snapshots stay immutable.

create table if not exists public.ems_container_replacement_actions (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete cascade,
  container_type text not null check (container_type in ('drug_box', 'pediatric_bag')),
  container_id uuid not null,
  inspection_id uuid not null,
  result_id uuid not null,
  assignment_id uuid,
  original_batch_id uuid,
  item_label text not null,
  original_expiration_date date,
  status text not null default 'outstanding' check (status in ('outstanding', 'replaced')),
  replacement_id uuid references public.ems_supply_batch_replacements(id) on delete set null,
  new_batch_id uuid references public.ems_supply_batches(id) on delete set null,
  replacement_expiration_date date,
  replaced_at timestamptz,
  replaced_by_member_id uuid references public.members(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (result_id, assignment_id)
);

create index if not exists ems_container_replacement_actions_open_idx
  on public.ems_container_replacement_actions (department_id, status, created_at desc);

alter table public.ems_container_replacement_actions enable row level security;
drop policy if exists ems_container_replacement_actions_select on public.ems_container_replacement_actions;
create policy ems_container_replacement_actions_select
  on public.ems_container_replacement_actions
  for select to authenticated
  using (exists (
    select 1 from public.auth_user_department_memberships m
    where m.auth_user_id = auth.uid()
      and m.department_id = ems_container_replacement_actions.department_id
  ));
grant select on public.ems_container_replacement_actions to authenticated;

create or replace function public.create_ems_container_replacement_action()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_container_type text;
  v_container_id uuid;
  v_assignment jsonb;
  v_has_assignment boolean := false;
begin
  if new.result_status <> 'expired' then
    return new;
  end if;

  if tg_table_name = 'drug_box_checklist_results' then
    v_container_type := 'drug_box';
    select i.drug_box_id into v_container_id
      from public.drug_box_inspections i
      where i.id = new.inspection_id and i.department_id = new.department_id;
  else
    v_container_type := 'pediatric_bag';
    v_container_id := new.pediatric_bag_id;
  end if;

  for v_assignment in
    select value
    from jsonb_array_elements(coalesce(new.expiration_snapshot, '[]'::jsonb))
  loop
    if nullif(v_assignment->>'assignment_id', '') is not null then
      v_has_assignment := true;
      insert into public.ems_container_replacement_actions (
        department_id, container_type, container_id, inspection_id, result_id,
        assignment_id, original_batch_id, item_label, original_expiration_date
      ) values (
        new.department_id, v_container_type, v_container_id, new.inspection_id, new.id,
        (v_assignment->>'assignment_id')::uuid,
        nullif(v_assignment->>'batch_id', '')::uuid,
        coalesce(v_assignment->>'supply_name', new.item_label_snapshot),
        nullif(v_assignment->>'expiration_date', '')::date
      )
      on conflict (result_id, assignment_id) do nothing;
    end if;
  end loop;

  if not v_has_assignment then
    insert into public.ems_container_replacement_actions (
      department_id, container_type, container_id, inspection_id, result_id,
      assignment_id, original_batch_id, item_label, original_expiration_date
    ) values (
      new.department_id, v_container_type, v_container_id, new.inspection_id, new.id,
      null, null, new.item_label_snapshot, null
    );
  end if;

  return new;
end;
$function$;

drop trigger if exists drug_box_replacement_action_after_result on public.drug_box_checklist_results;
create trigger drug_box_replacement_action_after_result
  after insert on public.drug_box_checklist_results
  for each row execute function public.create_ems_container_replacement_action();

drop trigger if exists pediatric_bag_replacement_action_after_result on public.pediatric_bag_checklist_results;
create trigger pediatric_bag_replacement_action_after_result
  after insert on public.pediatric_bag_checklist_results
  for each row execute function public.create_ems_container_replacement_action();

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
    where id = v_action.id;

  return query select v_action.id, v_replacement.replacement_id, v_replacement.new_batch_id, v_now;
end;
$function$;

revoke all on function public.record_ems_container_inspection_replacement(uuid, date) from public, anon;
grant execute on function public.record_ems_container_inspection_replacement(uuid, date) to authenticated;
