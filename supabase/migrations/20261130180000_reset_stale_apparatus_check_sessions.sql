-- Reset stale apparatus check drafts so checklist marks do not carry into a new daily check.
-- Also remove the mistakenly configured Red Oak checklist item 141.

update public.apparatus_inspection_checklist_items i
set is_active = false, is_required = false, updated_at = now()
from public.departments d, public.apparatus a
where d.id = i.department_id
  and a.id = i.apparatus_id
  and d.name = 'Red Oak Fire Department'
  and a.name = 'Daily Apparatus Checks'
  and i.item_label = '141'
  and i.section_name = 'Apparatus';

-- Clear the one stale Red Oak test session and its draft checklist marks.
with expired_test_session as (
  update public.apparatus_check_sessions
  set state = 'expired', expired_at = now(), updated_at = now()
  where id = 'fd9f6ae2-0fab-4c1d-bf30-d2023f079bda'
    and state = 'in_progress'
  returning department_id, apparatus_id, member_id
)
delete from public.apparatus_inspection_checklist_progress p
using expired_test_session s
where p.department_id = s.department_id
  and p.apparatus_id = s.apparatus_id
  and p.member_id = s.member_id;

create or replace function public.get_or_create_apparatus_check_session(
  p_apparatus_id uuid,
  p_existing_session_id uuid default null,
  p_selected_result text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_apparatus_id uuid;
  v_department_id uuid;
  v_requester_id uuid;
  v_requester_department_id uuid;
  v_requester_email text;
  v_session_id uuid;
  v_expired_count integer := 0;
begin
  if p_selected_result is not null and p_selected_result not in ('ready', 'needs_attention', 'out_of_service') then
    raise exception 'Invalid selected result.';
  end if;

  select a.id, a.department_id
  into v_apparatus_id, v_department_id
  from public.apparatus a
  where a.id = p_apparatus_id
  limit 1;

  if v_apparatus_id is null then
    raise exception 'Apparatus not found.';
  end if;

  if v_department_id is null then
    raise exception 'No department found for apparatus.';
  end if;

  if auth.uid() is not null then
    select m.id, m.department_id
    into v_requester_id, v_requester_department_id
    from public.members m
    where m.auth_user_id = auth.uid()
      and m.department_id = v_department_id
      and coalesce(m.active, false) = true
    order by m.id
    limit 1;
  end if;

  if v_requester_id is null then
    select lower(coalesce(u.email, ''))
    into v_requester_email
    from auth.users u
    where u.id = auth.uid()
      and u.deleted_at is null
    limit 1;

    if coalesce(v_requester_email, '') = '' then
      v_requester_email := lower(coalesce(auth.email(), ''));
    end if;

    if coalesce(v_requester_email, '') <> '' then
      select m.id, m.department_id
      into v_requester_id, v_requester_department_id
      from public.members m
      where lower(coalesce(m.email, '')) = v_requester_email
        and m.department_id = v_department_id
        and coalesce(m.active, false) = true
      order by case when auth.uid() is not null and m.auth_user_id = auth.uid() then 0 else 1 end, m.id
      limit 1;
    end if;
  end if;

  if v_requester_id is null then
    raise exception 'Unable to resolve requesting member for this apparatus department.';
  end if;

  if v_requester_department_id is distinct from v_department_id then
    raise exception 'Requesting member does not belong to the apparatus department.';
  end if;

  -- A daily apparatus check must not resume an abandoned draft from a prior day.
  update public.apparatus_check_sessions
  set state = 'expired', expired_at = now(), updated_at = now()
  where apparatus_id = v_apparatus_id
    and department_id = v_department_id
    and member_id = v_requester_id
    and state = 'in_progress'
    and completed_at is null
    and abandoned_at is null
    and expired_at is null
    and started_at < now() - interval '24 hours';

  get diagnostics v_expired_count = row_count;

  if v_expired_count > 0 then
    delete from public.apparatus_inspection_checklist_progress
    where apparatus_id = v_apparatus_id
      and department_id = v_department_id
      and member_id = v_requester_id;
  end if;

  if p_existing_session_id is not null then
    select s.id
    into v_session_id
    from public.apparatus_check_sessions s
    where s.id = p_existing_session_id
      and s.apparatus_id = v_apparatus_id
      and s.department_id = v_department_id
      and s.member_id = v_requester_id
      and s.state = 'in_progress'
      and s.completed_at is null
      and s.abandoned_at is null
      and s.expired_at is null
    order by s.started_at desc
    limit 1
    for update;

    if v_session_id is not null then
      update public.apparatus_check_sessions
      set
        selected_result_draft = coalesce(p_selected_result, selected_result_draft),
        updated_at = now()
      where id = v_session_id;

      return v_session_id;
    end if;
  end if;

  select s.id
  into v_session_id
  from public.apparatus_check_sessions s
  where s.apparatus_id = v_apparatus_id
    and s.department_id = v_department_id
    and s.member_id = v_requester_id
    and s.state = 'in_progress'
    and s.completed_at is null
    and s.abandoned_at is null
    and s.expired_at is null
  order by s.started_at desc
  limit 1
  for update;

  if v_session_id is not null then
    update public.apparatus_check_sessions
    set
      selected_result_draft = coalesce(p_selected_result, selected_result_draft),
      updated_at = now()
    where id = v_session_id;

    return v_session_id;
  end if;

  insert into public.apparatus_check_sessions (
    apparatus_id,
    department_id,
    member_id,
    state,
    selected_result_draft,
    started_at,
    created_at,
    updated_at
  )
  values (
    v_apparatus_id,
    v_department_id,
    v_requester_id,
    'in_progress',
    p_selected_result,
    now(),
    now(),
    now()
  )
  returning id into v_session_id;

  return v_session_id;
end;
$$;

