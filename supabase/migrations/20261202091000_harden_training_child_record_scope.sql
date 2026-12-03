-- Close remaining training reads and evidence-parent checks with exact membership.
drop policy if exists training_assignments_select_by_department on public.training_assignments;
create policy training_assignments_select_by_department
on public.training_assignments for select to authenticated
using (exists (
  select 1 from public.members m
  where m.department_id = training_assignments.department_id
    and m.auth_user_id = auth.uid()
    and m.active is true
));

drop policy if exists training_assignment_members_select_self_or_permission on public.training_assignment_members;
create policy training_assignment_members_select_self_or_permission
on public.training_assignment_members for select to authenticated
using (
  exists (
    select 1 from public.members m
    where m.department_id = training_assignment_members.department_id
      and m.auth_user_id = auth.uid()
      and m.active is true
      and (
        m.id = training_assignment_members.member_id
        or public.member_has_app_permission(training_assignment_members.department_id, 'training_management')
        or public.member_has_app_permission(training_assignment_members.department_id, 'homework_assignment')
        or public.member_has_app_permission(training_assignment_members.department_id, 'training_review')
      )
  )
  or exists (
    select 1
    from public.auth_user_department_memberships audm
    join public.members manager
      on manager.id = audm.member_id
     and manager.department_id = audm.department_id
     and manager.auth_user_id = audm.auth_user_id
     and manager.active is true
    where audm.auth_user_id = auth.uid()
      and audm.department_id = training_assignment_members.department_id
      and audm.can_manage_personnel is true
  )
);

drop policy if exists training_assignment_members_update_self_submission on public.training_assignment_members;
create policy training_assignment_members_update_self_submission
on public.training_assignment_members for update to authenticated
using (
  exists (
    select 1 from public.members m
    where m.id = training_assignment_members.member_id
      and m.department_id = training_assignment_members.department_id
      and m.auth_user_id = auth.uid()
      and m.active is true
  )
)
with check (
  exists (
    select 1 from public.members m
    where m.id = training_assignment_members.member_id
      and m.department_id = training_assignment_members.department_id
      and m.auth_user_id = auth.uid()
      and m.active is true
  )
  and exists (
    select 1 from public.training_assignments a
    where a.id = training_assignment_members.training_assignment_id
      and a.department_id = training_assignment_members.department_id
  )
  and completion_status in ('assigned', 'in_progress', 'submitted', 'pending_review')
  and reviewed_by is null
  and reviewed_at is null
  and review_notes is null
);

drop policy if exists training_outside_submissions_select_self_or_permission on public.training_outside_submissions;
create policy training_outside_submissions_select_self_or_permission
on public.training_outside_submissions for select to authenticated
using (
  exists (
    select 1 from public.members m
    where m.department_id = training_outside_submissions.department_id
      and m.auth_user_id = auth.uid()
      and m.active is true
      and (
        m.id = training_outside_submissions.member_id
        or public.member_has_app_permission(training_outside_submissions.department_id, 'training_management')
        or public.member_has_app_permission(training_outside_submissions.department_id, 'training_review')
      )
  )
  or exists (
    select 1
    from public.auth_user_department_memberships audm
    join public.members manager
      on manager.id = audm.member_id
     and manager.department_id = audm.department_id
     and manager.auth_user_id = audm.auth_user_id
     and manager.active is true
    where audm.auth_user_id = auth.uid()
      and audm.department_id = training_outside_submissions.department_id
      and audm.can_manage_personnel is true
  )
);

drop policy if exists training_outside_submission_members_insert_owner on public.training_outside_submission_members;
create policy training_outside_submission_members_insert_owner
on public.training_outside_submission_members for insert to authenticated
with check (
  exists (
    select 1
    from public.members owner
    join public.training_outside_submissions s
      on s.id = training_outside_submission_members.submission_id
     and s.department_id = training_outside_submission_members.department_id
    where owner.id = s.member_id
      and owner.department_id = s.department_id
      and owner.active is true
      and owner.auth_user_id = auth.uid()
      and training_outside_submission_members.created_by = owner.id
  )
  and exists (
    select 1 from public.members participant
    where participant.id = training_outside_submission_members.member_id
      and participant.department_id = training_outside_submission_members.department_id
      and participant.active is true
  )
);

drop policy if exists training_outside_submission_members_select_by_department_member on public.training_outside_submission_members;
create policy training_outside_submission_members_select_by_department_member
on public.training_outside_submission_members for select to authenticated
using (exists (
  select 1 from public.members m
  where m.department_id = training_outside_submission_members.department_id
    and m.auth_user_id = auth.uid()
    and m.active is true
));

-- Every evidence row must point to a parent in the same department/member
-- scope. Uploading users must also be linked to that exact department.
drop policy if exists training_event_attendance_evidence_insert_self_or_role on public.training_event_attendance_evidence;
create policy training_event_attendance_evidence_insert_self_or_role
on public.training_event_attendance_evidence for insert to authenticated
with check (
  exists (
    select 1 from public.training_event_attendance a
    where a.id = training_event_attendance_evidence.event_attendance_id
      and a.department_id = training_event_attendance_evidence.department_id
      and a.member_id = training_event_attendance_evidence.member_id
  )
  and exists (
    select 1 from public.members uploader
    where uploader.id = training_event_attendance_evidence.uploaded_by
      and uploader.department_id = training_event_attendance_evidence.department_id
      and uploader.auth_user_id = auth.uid()
      and uploader.active is true
  )
  and (
    exists (
      select 1 from public.members subject
      where subject.id = training_event_attendance_evidence.member_id
        and subject.department_id = training_event_attendance_evidence.department_id
        and subject.auth_user_id = auth.uid()
        and subject.active is true
    )
    or public.member_has_app_permission(department_id, 'training_management')
    or public.member_has_app_permission(department_id, 'training_review')
  )
);

drop policy if exists training_assignment_member_evidence_insert_self_or_role on public.training_assignment_member_evidence;
create policy training_assignment_member_evidence_insert_self_or_role
on public.training_assignment_member_evidence for insert to authenticated
with check (
  exists (
    select 1 from public.training_assignment_members am
    where am.id = training_assignment_member_evidence.assignment_member_id
      and am.department_id = training_assignment_member_evidence.department_id
      and am.member_id = training_assignment_member_evidence.member_id
  )
  and exists (
    select 1 from public.members uploader
    where uploader.id = training_assignment_member_evidence.uploaded_by
      and uploader.department_id = training_assignment_member_evidence.department_id
      and uploader.auth_user_id = auth.uid()
      and uploader.active is true
  )
  and (
    exists (
      select 1 from public.members subject
      where subject.id = training_assignment_member_evidence.member_id
        and subject.department_id = training_assignment_member_evidence.department_id
        and subject.auth_user_id = auth.uid()
        and subject.active is true
    )
    or public.member_has_app_permission(department_id, 'training_management')
    or public.member_has_app_permission(department_id, 'training_review')
  )
);

drop policy if exists training_outside_submission_evidence_insert_self_or_role on public.training_outside_submission_evidence;
create policy training_outside_submission_evidence_insert_self_or_role
on public.training_outside_submission_evidence for insert to authenticated
with check (
  exists (
    select 1 from public.training_outside_submissions s
    where s.id = training_outside_submission_evidence.submission_id
      and s.department_id = training_outside_submission_evidence.department_id
      and s.member_id = training_outside_submission_evidence.member_id
  )
  and exists (
    select 1 from public.members uploader
    where uploader.id = training_outside_submission_evidence.uploaded_by
      and uploader.department_id = training_outside_submission_evidence.department_id
      and uploader.auth_user_id = auth.uid()
      and uploader.active is true
  )
  and (
    exists (
      select 1 from public.members subject
      where subject.id = training_outside_submission_evidence.member_id
        and subject.department_id = training_outside_submission_evidence.department_id
        and subject.auth_user_id = auth.uid()
        and subject.active is true
    )
    or public.member_has_app_permission(department_id, 'training_management')
    or public.member_has_app_permission(department_id, 'training_review')
  )
);


-- Updates must preserve the same parent/member/department invariants as inserts.
-- A department manager may update evidence only while it remains attached to
-- the matching child record and all referenced members remain in that tenant.
drop policy if exists training_event_attendance_evidence_update_self_or_role on public.training_event_attendance_evidence;
create policy training_event_attendance_evidence_update_self_or_role
on public.training_event_attendance_evidence for update to authenticated
using (
  (public.member_has_app_permission(department_id, 'training_management')
   or public.member_has_app_permission(department_id, 'training_review'))
  and exists (
    select 1 from public.training_event_attendance a
    where a.id = training_event_attendance_evidence.event_attendance_id
      and a.department_id = training_event_attendance_evidence.department_id
      and a.member_id = training_event_attendance_evidence.member_id
  )
)
with check (
  (public.member_has_app_permission(department_id, 'training_management')
   or public.member_has_app_permission(department_id, 'training_review'))
  and exists (
    select 1 from public.training_event_attendance a
    where a.id = training_event_attendance_evidence.event_attendance_id
      and a.department_id = training_event_attendance_evidence.department_id
      and a.member_id = training_event_attendance_evidence.member_id
  )
  and exists (
    select 1 from public.members subject
    where subject.id = training_event_attendance_evidence.member_id
      and subject.department_id = training_event_attendance_evidence.department_id
  )
  and (
    training_event_attendance_evidence.uploaded_by is null
    or exists (
      select 1 from public.members uploader
      where uploader.id = training_event_attendance_evidence.uploaded_by
        and uploader.department_id = training_event_attendance_evidence.department_id
    )
  )
);

drop policy if exists training_assignment_member_evidence_update_self_or_role on public.training_assignment_member_evidence;
create policy training_assignment_member_evidence_update_self_or_role
on public.training_assignment_member_evidence for update to authenticated
using (
  (public.member_has_app_permission(department_id, 'training_management')
   or public.member_has_app_permission(department_id, 'training_review'))
  and exists (
    select 1 from public.training_assignment_members am
    where am.id = training_assignment_member_evidence.assignment_member_id
      and am.department_id = training_assignment_member_evidence.department_id
      and am.member_id = training_assignment_member_evidence.member_id
  )
)
with check (
  (public.member_has_app_permission(department_id, 'training_management')
   or public.member_has_app_permission(department_id, 'training_review'))
  and exists (
    select 1 from public.training_assignment_members am
    where am.id = training_assignment_member_evidence.assignment_member_id
      and am.department_id = training_assignment_member_evidence.department_id
      and am.member_id = training_assignment_member_evidence.member_id
  )
  and exists (
    select 1 from public.members subject
    where subject.id = training_assignment_member_evidence.member_id
      and subject.department_id = training_assignment_member_evidence.department_id
  )
  and (
    training_assignment_member_evidence.uploaded_by is null
    or exists (
      select 1 from public.members uploader
      where uploader.id = training_assignment_member_evidence.uploaded_by
        and uploader.department_id = training_assignment_member_evidence.department_id
    )
  )
);

drop policy if exists training_outside_submission_evidence_update_self_or_role on public.training_outside_submission_evidence;
create policy training_outside_submission_evidence_update_self_or_role
on public.training_outside_submission_evidence for update to authenticated
using (
  (public.member_has_app_permission(department_id, 'training_management')
   or public.member_has_app_permission(department_id, 'training_review'))
  and exists (
    select 1 from public.training_outside_submissions s
    where s.id = training_outside_submission_evidence.submission_id
      and s.department_id = training_outside_submission_evidence.department_id
      and s.member_id = training_outside_submission_evidence.member_id
  )
)
with check (
  (public.member_has_app_permission(department_id, 'training_management')
   or public.member_has_app_permission(department_id, 'training_review'))
  and exists (
    select 1 from public.training_outside_submissions s
    where s.id = training_outside_submission_evidence.submission_id
      and s.department_id = training_outside_submission_evidence.department_id
      and s.member_id = training_outside_submission_evidence.member_id
  )
  and exists (
    select 1 from public.members subject
    where subject.id = training_outside_submission_evidence.member_id
      and subject.department_id = training_outside_submission_evidence.department_id
  )
  and (
    training_outside_submission_evidence.uploaded_by is null
    or exists (
      select 1 from public.members uploader
      where uploader.id = training_outside_submission_evidence.uploaded_by
        and uploader.department_id = training_outside_submission_evidence.department_id
    )
  )
);


-- Evidence SELECT must also validate its parent link. Department/member fields on
-- an evidence row are not trusted as proof that its parent belongs to that tenant.
drop policy if exists training_event_attendance_evidence_select_self_or_role on public.training_event_attendance_evidence;
create policy training_event_attendance_evidence_select_self_or_role
on public.training_event_attendance_evidence for select to authenticated
using (
  exists (
    select 1 from public.training_event_attendance a
    where a.id = training_event_attendance_evidence.event_attendance_id
      and a.department_id = training_event_attendance_evidence.department_id
      and a.member_id = training_event_attendance_evidence.member_id
  )
  and (
    exists (
      select 1 from public.members subject
      where subject.id = training_event_attendance_evidence.member_id
        and subject.department_id = training_event_attendance_evidence.department_id
        and subject.auth_user_id = auth.uid()
        and subject.active is true
    )
    or public.member_has_app_permission(department_id, 'training_management')
    or public.member_has_app_permission(department_id, 'training_review')
  )
);

drop policy if exists training_assignment_member_evidence_select_self_or_role on public.training_assignment_member_evidence;
create policy training_assignment_member_evidence_select_self_or_role
on public.training_assignment_member_evidence for select to authenticated
using (
  exists (
    select 1 from public.training_assignment_members am
    where am.id = training_assignment_member_evidence.assignment_member_id
      and am.department_id = training_assignment_member_evidence.department_id
      and am.member_id = training_assignment_member_evidence.member_id
  )
  and (
    exists (
      select 1 from public.members subject
      where subject.id = training_assignment_member_evidence.member_id
        and subject.department_id = training_assignment_member_evidence.department_id
        and subject.auth_user_id = auth.uid()
        and subject.active is true
    )
    or public.member_has_app_permission(department_id, 'training_management')
    or public.member_has_app_permission(department_id, 'training_review')
  )
);

drop policy if exists training_outside_submission_evidence_select_self_or_role on public.training_outside_submission_evidence;
create policy training_outside_submission_evidence_select_self_or_role
on public.training_outside_submission_evidence for select to authenticated
using (
  exists (
    select 1 from public.training_outside_submissions s
    where s.id = training_outside_submission_evidence.submission_id
      and s.department_id = training_outside_submission_evidence.department_id
      and s.member_id = training_outside_submission_evidence.member_id
  )
  and (
    exists (
      select 1 from public.members subject
      where subject.id = training_outside_submission_evidence.member_id
        and subject.department_id = training_outside_submission_evidence.department_id
        and subject.auth_user_id = auth.uid()
        and subject.active is true
    )
    or public.member_has_app_permission(department_id, 'training_management')
    or public.member_has_app_permission(department_id, 'training_review')
  )
);
