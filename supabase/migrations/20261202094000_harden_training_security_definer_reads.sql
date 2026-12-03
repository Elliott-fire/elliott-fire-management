-- Close SECURITY DEFINER training RPCs that still accepted email-only membership.
-- These functions are callable by authenticated clients and must never infer tenant
-- membership from an email address. Managers may read another member's submissions
-- only when they hold the corresponding permission in that same department.

create or replace function public.get_active_department_training_members(p_department_id uuid)
returns table (id uuid, first_name text, last_name text)
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $function$
  select m.id, m.first_name, m.last_name
  from public.members m
  where m.department_id = p_department_id
    and coalesce(m.active, false) is true
    and auth.uid() is not null
    and exists (
      select 1
      from public.members requester
      where requester.department_id = p_department_id
        and requester.auth_user_id = auth.uid()
        and requester.active is true
    )
  order by m.last_name, m.first_name;
$function$;

revoke all on function public.get_active_department_training_members(uuid) from public;
revoke all on function public.get_active_department_training_members(uuid) from anon;
grant execute on function public.get_active_department_training_members(uuid) to authenticated;

create or replace function public.get_member_training_outside_submissions(
  p_department_id uuid,
  p_member_id uuid
)
returns setof public.training_outside_submissions
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $function$
  select s.*
  from public.training_outside_submissions s
  where s.department_id = p_department_id
    and exists (
      select 1
      from public.members target
      where target.id = p_member_id
        and target.department_id = p_department_id
        and target.active is true
    )
    and exists (
      select 1
      from public.members requester
      where requester.department_id = p_department_id
        and requester.auth_user_id = auth.uid()
        and requester.active is true
        and (
          requester.id = p_member_id
          or public.member_has_app_permission(p_department_id, 'training_management')
          or public.member_has_app_permission(p_department_id, 'training_review')
        )
    )
    and (
      s.member_id = p_member_id
      or exists (
        select 1
        from public.training_outside_submission_members sm
        where sm.department_id = s.department_id
          and sm.submission_id = s.id
          and sm.member_id = p_member_id
      )
    )
  order by s.training_date desc, s.created_at desc;
$function$;

revoke all on function public.get_member_training_outside_submissions(uuid, uuid) from public;
revoke all on function public.get_member_training_outside_submissions(uuid, uuid) from anon;
grant execute on function public.get_member_training_outside_submissions(uuid, uuid) to authenticated;
