-- Enforce exact authenticated membership for all training tenant boundaries.
-- This migration intentionally removes email-based authorization fallbacks.
-- Email addresses are not tenant identity; every operation must resolve an active
-- member row linked to auth.uid() in the row's own department.

-- Remove the legacy overload if an environment has not yet recorded the ISO-field migration.
-- Keeping both signatures would leave an older email-authorized SECURITY DEFINER RPC callable.
drop function if exists public.create_outside_training_submission(
  uuid,text,uuid,date,numeric,boolean,text,uuid,boolean,text,text,text,uuid[]
);

create or replace function public.create_outside_training_submission(
  p_department_id uuid,
  p_title text,
  p_category_id uuid,
  p_training_date date,
  p_hours numeric,
  p_is_ems_training boolean,
  p_ems_core_topic text,
  p_ems_course_definition_id uuid,
  p_ems_needs_review boolean,
  p_ems_provider_name text,
  p_description text,
  p_notes text,
  p_participant_ids uuid[],
  p_iso_classifications text[] default '{}'::text[],
  p_iso_facility_id uuid default null,
  p_iso_pre_plan_id uuid default null,
  p_iso_driver_operator_training_type text default null
) returns uuid
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_owner_id uuid;
  v_submission_id uuid;
  v_participant_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authenticated user is required.';
  end if;

  select m.id into v_owner_id
  from public.members m
  where m.department_id = p_department_id
    and m.active is true
    and m.auth_user_id = auth.uid()
  order by m.id
  limit 1;

  if v_owner_id is null then
    raise exception 'Active membership in the selected department is required.';
  end if;

  if p_title is null or btrim(p_title) = '' or p_category_id is null
     or p_training_date is null or p_hours is null or p_hours <= 0 then
    raise exception 'Training title, category, date, and positive hours are required.';
  end if;

  if not exists (
    select 1 from public.training_categories c
    where c.id = p_category_id
      and c.department_id = p_department_id
      and c.active is true
  ) then
    raise exception 'Training category is not active in this department.';
  end if;

  if exists (
    select 1 from unnest(coalesce(p_participant_ids, '{}'::uuid[])) pid
    where not exists (
      select 1 from public.members m
      where m.id = pid
        and m.department_id = p_department_id
        and m.active is true
    )
  ) then
    raise exception 'All participants must be active members of this department.';
  end if;

  insert into public.training_outside_submissions (
    department_id, member_id, title, category_id, training_date, hours,
    is_ems_training, ems_core_topic, ems_course_definition_id, ems_needs_review,
    ems_provider_name, description, notes, status, created_by, updated_by,
    iso_classifications, iso_facility_id, iso_pre_plan_id, iso_driver_operator_training_type
  ) values (
    p_department_id, v_owner_id, btrim(p_title), p_category_id, p_training_date, p_hours,
    p_is_ems_training, p_ems_core_topic, p_ems_course_definition_id, p_ems_needs_review,
    p_ems_provider_name, p_description, p_notes, 'submitted', v_owner_id, v_owner_id,
    coalesce(p_iso_classifications, '{}'::text[]), p_iso_facility_id, p_iso_pre_plan_id,
    p_iso_driver_operator_training_type
  ) returning id into v_submission_id;

  if not (v_owner_id = any(coalesce(p_participant_ids, '{}'::uuid[]))) then
    insert into public.training_outside_submission_members (department_id, submission_id, member_id, created_by)
    values (p_department_id, v_submission_id, v_owner_id, v_owner_id);
  end if;

  foreach v_participant_id in array coalesce(p_participant_ids, '{}'::uuid[]) loop
    insert into public.training_outside_submission_members (department_id, submission_id, member_id, created_by)
    values (p_department_id, v_submission_id, v_participant_id, v_owner_id)
    on conflict do nothing;
  end loop;

  return v_submission_id;
end;
$function$;

-- Training event and attendance visibility: authenticated user must have a
-- linked active membership in the exact department on the row.
drop policy if exists training_events_select_by_department on public.training_events;
create policy training_events_select_by_department
on public.training_events for select to authenticated
using (exists (
  select 1 from public.members m
  where m.department_id = training_events.department_id
    and m.auth_user_id = auth.uid()
    and m.active is true
));

drop policy if exists training_event_attendance_select_by_department_member on public.training_event_attendance;
create policy training_event_attendance_select_by_department_member
on public.training_event_attendance for select to authenticated
using (exists (
  select 1 from public.members m
  where m.department_id = training_event_attendance.department_id
    and m.auth_user_id = auth.uid()
    and m.active is true
));

-- Remove email fallback from administrator-only destructive paths.
drop policy if exists training_events_delete_by_department_admin on public.training_events;
create policy training_events_delete_by_department_admin
on public.training_events for delete to authenticated
using (exists (
  select 1 from public.members m
  where m.department_id = training_events.department_id
    and m.auth_user_id = auth.uid()
    and m.active is true
    and lower(coalesce(m.role, '')) = 'administrator'
));

drop policy if exists training_event_attendance_delete_by_department_admin on public.training_event_attendance;
create policy training_event_attendance_delete_by_department_admin
on public.training_event_attendance for delete to authenticated
using (exists (
  select 1 from public.members m
  where m.department_id = training_event_attendance.department_id
    and m.auth_user_id = auth.uid()
    and m.active is true
    and lower(coalesce(m.role, '')) = 'administrator'
));

-- Training evidence is visible only to the exact linked member whose evidence
-- it is, or to a department training manager. The evidence row and parent row
-- must agree on department and member.
do $policies$
declare
  t text;
begin
  foreach t in array array[
    'training_event_attendance_evidence',
    'training_assignment_member_evidence',
    'training_outside_submission_evidence'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_select_self_or_role', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (
        exists (
          select 1 from public.members m
          where m.id = %I.member_id
            and m.department_id = %I.department_id
            and m.auth_user_id = auth.uid()
            and m.active is true
        )
        or public.member_has_app_permission(%I.department_id, ''training_management'')
        or public.member_has_app_permission(%I.department_id, ''training_review'')
      )',
      t || '_select_self_or_role', t, t, t, t, t
    );
  end loop;
end;
$policies$;

-- Insert/update evidence must belong to a department member and the matching
-- parent record. Authorization is self or department training manager.
drop policy if exists training_event_attendance_evidence_insert_self_or_role on public.training_event_attendance_evidence;
create policy training_event_attendance_evidence_insert_self_or_role
on public.training_event_attendance_evidence for insert to authenticated
with check (
  exists (
    select 1 from public.members m
    where m.id = training_event_attendance_evidence.member_id
      and m.department_id = training_event_attendance_evidence.department_id
      and m.auth_user_id = auth.uid()
      and m.active is true
  )
  or public.member_has_app_permission(department_id, 'training_management')
  or public.member_has_app_permission(department_id, 'training_review')
);

drop policy if exists training_assignment_member_evidence_insert_self_or_role on public.training_assignment_member_evidence;
create policy training_assignment_member_evidence_insert_self_or_role
on public.training_assignment_member_evidence for insert to authenticated
with check (
  exists (
    select 1 from public.members m
    where m.id = training_assignment_member_evidence.member_id
      and m.department_id = training_assignment_member_evidence.department_id
      and m.auth_user_id = auth.uid()
      and m.active is true
  )
  or public.member_has_app_permission(department_id, 'training_management')
  or public.member_has_app_permission(department_id, 'training_review')
);

drop policy if exists training_outside_submission_evidence_insert_self_or_role on public.training_outside_submission_evidence;
create policy training_outside_submission_evidence_insert_self_or_role
on public.training_outside_submission_evidence for insert to authenticated
with check (
  exists (
    select 1 from public.members m
    where m.id = training_outside_submission_evidence.member_id
      and m.department_id = training_outside_submission_evidence.department_id
      and m.auth_user_id = auth.uid()
      and m.active is true
  )
  or public.member_has_app_permission(department_id, 'training_management')
  or public.member_has_app_permission(department_id, 'training_review')
);

-- Update/delete of evidence requires an authorized manager in the same tenant.
drop policy if exists training_event_attendance_evidence_update_self_or_role on public.training_event_attendance_evidence;
create policy training_event_attendance_evidence_update_self_or_role
on public.training_event_attendance_evidence for update to authenticated
using (public.member_has_app_permission(department_id, 'training_management') or public.member_has_app_permission(department_id, 'training_review'))
with check (public.member_has_app_permission(department_id, 'training_management') or public.member_has_app_permission(department_id, 'training_review'));

drop policy if exists training_assignment_member_evidence_update_self_or_role on public.training_assignment_member_evidence;
create policy training_assignment_member_evidence_update_self_or_role
on public.training_assignment_member_evidence for update to authenticated
using (public.member_has_app_permission(department_id, 'training_management') or public.member_has_app_permission(department_id, 'training_review'))
with check (public.member_has_app_permission(department_id, 'training_management') or public.member_has_app_permission(department_id, 'training_review'));

drop policy if exists training_outside_submission_evidence_update_self_or_role on public.training_outside_submission_evidence;
create policy training_outside_submission_evidence_update_self_or_role
on public.training_outside_submission_evidence for update to authenticated
using (public.member_has_app_permission(department_id, 'training_management') or public.member_has_app_permission(department_id, 'training_review'))
with check (public.member_has_app_permission(department_id, 'training_management') or public.member_has_app_permission(department_id, 'training_review'));

drop policy if exists training_event_attendance_evidence_delete_by_department_admin on public.training_event_attendance_evidence;
create policy training_event_attendance_evidence_delete_by_department_admin
on public.training_event_attendance_evidence for delete to authenticated
using (public.member_has_app_permission(department_id, 'training_management'));

drop policy if exists training_assignment_member_evidence_delete_by_department_admin on public.training_assignment_member_evidence;
create policy training_assignment_member_evidence_delete_by_department_admin
on public.training_assignment_member_evidence for delete to authenticated
using (public.member_has_app_permission(department_id, 'training_management'));

drop policy if exists training_outside_submission_evidence_delete_by_department_admin on public.training_outside_submission_evidence;
create policy training_outside_submission_evidence_delete_by_department_admin
on public.training_outside_submission_evidence for delete to authenticated
using (public.member_has_app_permission(department_id, 'training_management'));

-- Pin RPC execution to signed-in users only, regardless of prior function ACLs.
revoke all on function public.create_outside_training_submission(
  uuid,text,uuid,date,numeric,boolean,text,uuid,boolean,text,text,text,uuid[],text[],uuid,uuid,text
) from public, anon;
grant execute on function public.create_outside_training_submission(
  uuid,text,uuid,date,numeric,boolean,text,uuid,boolean,text,text,text,uuid[],text[],uuid,uuid,text
) to authenticated;
