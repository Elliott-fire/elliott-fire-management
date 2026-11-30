alter table public.apparatus_inspection_checklist_results
  add column if not exists note text;

insert into public.apparatus_inspection_checklist_items
  (department_id, apparatus_id, section_name, item_label, is_required, is_active, display_order)
select a.department_id, a.id, 'Generator Log', 'Generator Log', true, true,
       coalesce((select max(i.display_order) + 1
                 from public.apparatus_inspection_checklist_items i
                 where i.department_id = a.department_id and i.apparatus_id = a.id), 1)
from public.apparatus a
where a.id = 'e646a5eb-62f0-41cd-9c89-73a521c1548d'::uuid
  and a.department_id = '82f50d14-216a-4dd1-80f4-58459dc97b97'::uuid
  and not exists (
    select 1 from public.apparatus_inspection_checklist_items i
    where i.apparatus_id = a.id and i.department_id = a.department_id
      and i.item_label = 'Generator Log' and i.is_active = true
  );

create or replace function public.capture_rofd_generator_log_result()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_member_id uuid;
  v_note text;
  v_payload jsonb;
  v_today text;
begin
  if new.apparatus_id <> 'e646a5eb-62f0-41cd-9c89-73a521c1548d'::uuid
     or new.department_id <> '82f50d14-216a-4dd1-80f4-58459dc97b97'::uuid
     or new.item_label_snapshot <> 'Generator Log' then
    return new;
  end if;

  select member_id into v_member_id
  from public.apparatus_inspections
  where id = new.inspection_id
    and apparatus_id = new.apparatus_id
    and department_id = new.department_id;

  select p.note into v_note
  from public.apparatus_inspection_checklist_progress p
  where p.department_id = new.department_id
    and p.apparatus_id = new.apparatus_id
    and p.member_id = v_member_id
    and p.checklist_item_id = new.checklist_item_id
    and p.status = 'checked';

  if v_note is null then
    raise exception 'Complete all Generator Log fields before passing the Station Generator check.';
  end if;

  begin
    v_payload := v_note::jsonb;
  exception when others then
    raise exception 'The Generator Log entry is invalid. Please complete the form again.';
  end;

  v_today := to_char(current_timestamp at time zone 'America/Chicago', 'YYYY-MM-DD');

  if coalesce(v_payload->>'date', '') <> v_today
     or coalesce(trim(v_payload->>'timeOn'), '') = ''
     or coalesce(trim(v_payload->>'timeOff'), '') = ''
     or coalesce(trim(v_payload->>'details'), '') = ''
     or coalesce(trim(v_payload->>'fuelLevel'), '') = '' then
    raise exception 'Complete Date, Time On, Time Off, Details (enter N/A if none), and Fuel Level before passing the Generator Log.';
  end if;

  new.note := v_note;
  return new;
end;
$$;

drop trigger if exists trg_capture_rofd_generator_log_result
  on public.apparatus_inspection_checklist_results;

create trigger trg_capture_rofd_generator_log_result
before insert on public.apparatus_inspection_checklist_results
for each row execute function public.capture_rofd_generator_log_result();


create or replace function public.require_rofd_generator_log_before_inspection()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_item_id uuid;
  v_note text;
  v_payload jsonb;
  v_today text;
begin
  if new.apparatus_id <> 'e646a5eb-62f0-41cd-9c89-73a521c1548d'::uuid
     or new.department_id <> '82f50d14-216a-4dd1-80f4-58459dc97b97'::uuid then
    return new;
  end if;

  select id into v_item_id
  from public.apparatus_inspection_checklist_items
  where apparatus_id = new.apparatus_id
    and department_id = new.department_id
    and item_label = 'Generator Log'
    and is_active = true
  limit 1;

  if v_item_id is null then
    raise exception 'The required Station Generator Log is not configured.';
  end if;

  select note into v_note
  from public.apparatus_inspection_checklist_progress
  where department_id = new.department_id
    and apparatus_id = new.apparatus_id
    and member_id = new.member_id
    and checklist_item_id = v_item_id
    and status = 'checked';

  if v_note is null then
    raise exception 'Complete and save the Station Generator Log before passing this inspection.';
  end if;

  begin
    v_payload := v_note::jsonb;
  exception when others then
    raise exception 'The Station Generator Log entry is invalid. Please complete the form again.';
  end;

  v_today := to_char(current_timestamp at time zone 'America/Chicago', 'YYYY-MM-DD');
  if coalesce(v_payload->>'date', '') <> v_today
     or coalesce(trim(v_payload->>'timeOn'), '') = ''
     or coalesce(trim(v_payload->>'timeOff'), '') = ''
     or coalesce(trim(v_payload->>'details'), '') = ''
     or coalesce(trim(v_payload->>'fuelLevel'), '') = '' then
    raise exception 'Complete Date, Time On, Time Off, Details (enter N/A if none), and Fuel Level before completing the Station Generator inspection.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_require_rofd_generator_log_before_inspection
  on public.apparatus_inspections;

create trigger trg_require_rofd_generator_log_before_inspection
before insert on public.apparatus_inspections
for each row execute function public.require_rofd_generator_log_before_inspection();


create or replace function public.append_rofd_generator_log_to_inspection_history()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_payload jsonb;
  v_history_text text;
begin
  if new.apparatus_id <> 'e646a5eb-62f0-41cd-9c89-73a521c1548d'::uuid
     or new.department_id <> '82f50d14-216a-4dd1-80f4-58459dc97b97'::uuid
     or new.item_label_snapshot <> 'Generator Log'
     or new.note is null then
    return new;
  end if;

  v_payload := new.note::jsonb;
  v_history_text := format(
    E'Generator Log\\nDate: %s\\nTime On: %s\\nTime Off: %s\\nDetails: %s\\nFuel Level: %s',
    v_payload->>'date',
    v_payload->>'timeOn',
    v_payload->>'timeOff',
    v_payload->>'details',
    v_payload->>'fuelLevel'
  );

  update public.apparatus_inspections
  set notes = concat_ws(E'\\n\\n', nullif(btrim(notes), ''), v_history_text)
  where id = new.inspection_id;

  return new;
end;
$$;

drop trigger if exists trg_append_rofd_generator_log_to_inspection_history
  on public.apparatus_inspection_checklist_results;

create trigger trg_append_rofd_generator_log_to_inspection_history
after insert on public.apparatus_inspection_checklist_results
for each row execute function public.append_rofd_generator_log_to_inspection_history();
