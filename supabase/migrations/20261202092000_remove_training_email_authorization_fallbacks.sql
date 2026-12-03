-- Remove the remaining email-based training mutation paths.
drop policy if exists training_outside_submissions_insert_by_self_or_permission on public.training_outside_submissions;
create policy training_outside_submissions_insert_by_self_or_permission
on public.training_outside_submissions for insert to authenticated
with check (
  auth.uid() is not null
  and exists (
    select 1 from public.members m
    where m.auth_user_id = auth.uid()
      and m.department_id = training_outside_submissions.department_id
      and m.active is true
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
  exists (
    select 1 from public.members m
    where m.auth_user_id = auth.uid()
      and m.active is true
      and m.id = training_outside_submissions.member_id
      and m.department_id = training_outside_submissions.department_id
  )
  and status in ('draft', 'rejected')
)
with check (
  exists (
    select 1 from public.members m
    where m.auth_user_id = auth.uid()
      and m.active is true
      and m.id = training_outside_submissions.member_id
      and m.department_id = training_outside_submissions.department_id
  )
  and status in ('draft', 'submitted', 'rejected')
  and (
    category_id is null
    or exists (
      select 1 from public.training_categories c
      where c.id = training_outside_submissions.category_id
        and c.department_id = training_outside_submissions.department_id
    )
  )
  and (
    status = 'rejected'
    or (reviewed_by is null and reviewed_at is null)
  )
);

drop policy if exists training_outside_submissions_delete_by_department_admin on public.training_outside_submissions;
create policy training_outside_submissions_delete_by_department_admin
on public.training_outside_submissions for delete to authenticated
using (exists (
  select 1 from public.members m
  where m.department_id = training_outside_submissions.department_id
    and m.auth_user_id = auth.uid()
    and m.active is true
    and lower(coalesce(m.role, '')) = 'administrator'
));

drop policy if exists training_assignments_delete_by_department_admin on public.training_assignments;
create policy training_assignments_delete_by_department_admin
on public.training_assignments for delete to authenticated
using (exists (
  select 1 from public.members m
  where m.department_id = training_assignments.department_id
    and m.auth_user_id = auth.uid()
    and m.active is true
    and lower(coalesce(m.role, '')) = 'administrator'
));

drop policy if exists training_assignment_members_delete_by_department_admin on public.training_assignment_members;
create policy training_assignment_members_delete_by_department_admin
on public.training_assignment_members for delete to authenticated
using (exists (
  select 1 from public.members m
  where m.department_id = training_assignment_members.department_id
    and m.auth_user_id = auth.uid()
    and m.active is true
    and lower(coalesce(m.role, '')) = 'administrator'
));


-- Evidence deletion is administrator-only and must resolve the caller by
-- authenticated user ID in the same active department (never by email).
drop policy if exists training_event_attendance_evidence_delete_by_department_admin on public.training_event_attendance_evidence;
create policy training_event_attendance_evidence_delete_by_department_admin
on public.training_event_attendance_evidence for delete to authenticated
using (exists (
  select 1 from public.members m
  where m.department_id = training_event_attendance_evidence.department_id
    and m.auth_user_id = auth.uid()
    and m.active is true
    and lower(coalesce(m.role, '')) = 'administrator'
));

drop policy if exists training_assignment_member_evidence_delete_by_department_admin on public.training_assignment_member_evidence;
create policy training_assignment_member_evidence_delete_by_department_admin
on public.training_assignment_member_evidence for delete to authenticated
using (exists (
  select 1 from public.members m
  where m.department_id = training_assignment_member_evidence.department_id
    and m.auth_user_id = auth.uid()
    and m.active is true
    and lower(coalesce(m.role, '')) = 'administrator'
));

drop policy if exists training_outside_submission_evidence_delete_by_department_admin on public.training_outside_submission_evidence;
create policy training_outside_submission_evidence_delete_by_department_admin
on public.training_outside_submission_evidence for delete to authenticated
using (exists (
  select 1 from public.members m
  where m.department_id = training_outside_submission_evidence.department_id
    and m.auth_user_id = auth.uid()
    and m.active is true
    and lower(coalesce(m.role, '')) = 'administrator'
));
