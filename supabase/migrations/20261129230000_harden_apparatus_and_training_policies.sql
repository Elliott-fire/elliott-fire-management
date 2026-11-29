-- Remove the legacy apparatus-inspection INSERT policy that checked only
-- department membership and could bypass the actual apparatus/department check.
drop policy if exists apparatus_inspections_insert_by_department on public.apparatus_inspections;

drop policy if exists apparatus_inspections_insert_actual_department on public.apparatus_inspections;
create policy apparatus_inspections_insert_actual_department
on public.apparatus_inspections for insert to authenticated
with check (
  auth.uid() is not null
  and public.can_write_apparatus_inspection(apparatus_id, department_id)
);

drop policy if exists apparatus_inspections_update_actual_department on public.apparatus_inspections;
create policy apparatus_inspections_update_actual_department
on public.apparatus_inspections for update to authenticated
using (
  auth.uid() is not null
  and public.can_write_apparatus_inspection(apparatus_id, department_id)
)
with check (
  auth.uid() is not null
  and public.can_write_apparatus_inspection(apparatus_id, department_id)
);

drop policy if exists apparatus_inspections_select_by_department on public.apparatus_inspections;
create policy apparatus_inspections_select_by_department
on public.apparatus_inspections for select to authenticated
using (
  auth.uid() is not null
  and exists (
    select 1
    from public.members m
    where m.department_id = apparatus_inspections.department_id
      and coalesce(m.active, false) = true
      and (m.auth_user_id = auth.uid() or lower(m.email) = lower(coalesce(auth.email(), '')))
  )
);

-- Keep member self-submission editing, but require an authenticated active member.
drop policy if exists training_assignment_members_update_self_submission on public.training_assignment_members;
create policy training_assignment_members_update_self_submission
on public.training_assignment_members for update to authenticated
using (
  auth.uid() is not null
  and exists (
    select 1
    from public.members m
    where (m.auth_user_id = auth.uid() or lower(m.email) = lower(coalesce(auth.email(), '')))
      and coalesce(m.active, false) = true
      and m.id = training_assignment_members.member_id
      and m.department_id = training_assignment_members.department_id
  )
)
with check (
  auth.uid() is not null
  and exists (
    select 1
    from public.members m
    where (m.auth_user_id = auth.uid() or lower(m.email) = lower(coalesce(auth.email(), '')))
      and coalesce(m.active, false) = true
      and m.id = training_assignment_members.member_id
      and m.department_id = training_assignment_members.department_id
  )
  and exists (
    select 1
    from public.training_assignments a
    where a.id = training_assignment_members.training_assignment_id
      and a.department_id = training_assignment_members.department_id
  )
  and completion_status = any (array['assigned','in_progress','submitted','pending_review'])
  and reviewed_by is null
  and reviewed_at is null
  and review_notes is null
);

-- Outside-training self-service policies also require an authenticated active
-- member. This closes email-empty/anonymous edge cases without changing normal
-- member or reviewer workflows.
drop policy if exists training_outside_submissions_insert_by_self_or_permission on public.training_outside_submissions;
create policy training_outside_submissions_insert_by_self_or_permission
on public.training_outside_submissions for insert to authenticated
with check (
  auth.uid() is not null
  and exists (
    select 1
    from public.members m
    where (m.auth_user_id = auth.uid() or lower(m.email) = lower(coalesce(auth.email(), '')))
      and coalesce(m.active, false) = true
      and m.department_id = training_outside_submissions.department_id
      and (
        m.id = training_outside_submissions.member_id
        or public.member_has_app_permission(training_outside_submissions.department_id, 'training_management')
        or public.member_has_app_permission(training_outside_submissions.department_id, 'training_review')
      )
  )
);

drop policy if exists training_outside_submissions_update_self_editable_only on public.training_outside_submissions;
create policy training_outside_submissions_update_self_editable_only
on public.training_outside_submissions for update to authenticated
using (
  auth.uid() is not null
  and exists (
    select 1
    from public.members m
    where (m.auth_user_id = auth.uid() or lower(m.email) = lower(coalesce(auth.email(), '')))
      and coalesce(m.active, false) = true
      and m.id = training_outside_submissions.member_id
      and m.department_id = training_outside_submissions.department_id
  )
  and status = any (array['draft','rejected'])
)
with check (
  auth.uid() is not null
  and exists (
    select 1
    from public.members m
    where (m.auth_user_id = auth.uid() or lower(m.email) = lower(coalesce(auth.email(), '')))
      and coalesce(m.active, false) = true
      and m.id = training_outside_submissions.member_id
      and m.department_id = training_outside_submissions.department_id
  )
  and status = any (array['draft','submitted','rejected'])
  and (
    category_id is null
    or exists (
      select 1
      from public.training_categories c
      where c.id = training_outside_submissions.category_id
        and c.department_id = training_outside_submissions.department_id
    )
  )
  and (
    status = 'rejected'
    or (reviewed_by is null and reviewed_at is null)
  )
);

-- Department-administrator deletion remains available to active authenticated
-- administrators. The permission-based delete policies remain unchanged.
drop policy if exists training_assignment_members_delete_by_department_admin on public.training_assignment_members;
create policy training_assignment_members_delete_by_department_admin
on public.training_assignment_members for delete to authenticated
using (
  auth.uid() is not null
  and exists (
    select 1
    from public.members m
    where m.department_id = training_assignment_members.department_id
      and coalesce(m.active, false) = true
      and lower(coalesce(m.role, '')) = 'administrator'
      and (m.auth_user_id = auth.uid() or lower(m.email) = lower(coalesce(auth.email(), '')))
  )
);

drop policy if exists training_assignments_delete_by_department_admin on public.training_assignments;
create policy training_assignments_delete_by_department_admin
on public.training_assignments for delete to authenticated
using (
  auth.uid() is not null
  and exists (
    select 1
    from public.members m
    where m.department_id = training_assignments.department_id
      and coalesce(m.active, false) = true
      and lower(coalesce(m.role, '')) = 'administrator'
      and (m.auth_user_id = auth.uid() or lower(m.email) = lower(coalesce(auth.email(), '')))
  )
);

drop policy if exists training_event_attendance_delete_by_department_admin on public.training_event_attendance;
create policy training_event_attendance_delete_by_department_admin
on public.training_event_attendance for delete to authenticated
using (
  auth.uid() is not null
  and exists (
    select 1
    from public.members m
    where m.department_id = training_event_attendance.department_id
      and coalesce(m.active, false) = true
      and lower(coalesce(m.role, '')) = 'administrator'
      and (m.auth_user_id = auth.uid() or lower(m.email) = lower(coalesce(auth.email(), '')))
  )
);

drop policy if exists training_events_delete_by_department_admin on public.training_events;
create policy training_events_delete_by_department_admin
on public.training_events for delete to authenticated
using (
  auth.uid() is not null
  and exists (
    select 1
    from public.members m
    where m.department_id = training_events.department_id
      and coalesce(m.active, false) = true
      and lower(coalesce(m.role, '')) = 'administrator'
      and (m.auth_user_id = auth.uid() or lower(m.email) = lower(coalesce(auth.email(), '')))
  )
);

drop policy if exists training_outside_submissions_delete_by_department_admin on public.training_outside_submissions;
create policy training_outside_submissions_delete_by_department_admin
on public.training_outside_submissions for delete to authenticated
using (
  auth.uid() is not null
  and exists (
    select 1
    from public.members m
    where m.department_id = training_outside_submissions.department_id
      and coalesce(m.active, false) = true
      and lower(coalesce(m.role, '')) = 'administrator'
      and (m.auth_user_id = auth.uid() or lower(m.email) = lower(coalesce(auth.email(), '')))
  )
);
