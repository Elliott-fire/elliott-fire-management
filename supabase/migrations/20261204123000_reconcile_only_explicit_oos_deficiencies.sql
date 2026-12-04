-- Apparatus OOS reconciliation only considers deficiencies explicitly marked OOS.
create or replace function public.reconcile_apparatus_oos_after_deficiency_resolution(
  p_deficiency_id uuid
)
returns jsonb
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
  v_current_status text;
  v_current_oos_source text;
  v_deficiency_status_name text;
  v_marked_out_of_service boolean := false;
  v_remaining_active_deficiency_count integer := 0;
  v_updated_count integer := 0;
begin
  if p_deficiency_id is null then
    raise exception 'Deficiency id is required.';
  end if;

  select d.apparatus_id, lower(coalesce(ds.name, '')), d.marked_out_of_service
  into v_apparatus_id, v_deficiency_status_name, v_marked_out_of_service
  from public.deficiencies d
  left join public.deficiency_statuses ds
    on ds.id = d.status
  where d.id = p_deficiency_id
  limit 1;

  if not found then
    raise exception 'Deficiency not found.';
  end if;

  if not coalesce(v_marked_out_of_service, false) then
    return jsonb_build_object(
      'apparatus_id', v_apparatus_id,
      'status_changed', false,
      'status', null,
      'out_of_service_source', null,
      'remaining_active_deficiency_count', null,
      'reason', 'deficiency_did_not_mark_out_of_service'
    );
  end if;

  if v_apparatus_id is null then
    return jsonb_build_object(
      'apparatus_id', null,
      'status_changed', false,
      'status', null,
      'out_of_service_source', null,
      'remaining_active_deficiency_count', null,
      'reason', 'no_apparatus_link'
    );
  end if;

  if v_deficiency_status_name not in ('resolved', 'closed') then
    raise exception 'Deficiency must be resolved before apparatus reconciliation.';
  end if;

  select a.department_id, a.status, a.out_of_service_source
  into v_department_id, v_current_status, v_current_oos_source
  from public.apparatus a
  where a.id = v_apparatus_id
  limit 1;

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

  if v_current_status is distinct from 'out_of_service' then
    return jsonb_build_object(
      'apparatus_id', v_apparatus_id,
      'status_changed', false,
      'status', v_current_status,
      'out_of_service_source', v_current_oos_source,
      'remaining_active_deficiency_count', null,
      'reason', 'apparatus_not_out_of_service'
    );
  end if;

  if v_current_oos_source is distinct from 'deficiency' then
    return jsonb_build_object(
      'apparatus_id', v_apparatus_id,
      'status_changed', false,
      'status', v_current_status,
      'out_of_service_source', v_current_oos_source,
      'remaining_active_deficiency_count', null,
      'reason', 'non_deficiency_oos_source'
    );
  end if;

  select count(*)
  into v_remaining_active_deficiency_count
  from public.deficiencies d
  left join public.deficiency_statuses ds
    on ds.id = d.status
  where d.apparatus_id = v_apparatus_id
    and d.marked_out_of_service = true
    and lower(coalesce(ds.name, '')) not in ('resolved', 'closed');

  if v_remaining_active_deficiency_count > 0 then
    return jsonb_build_object(
      'apparatus_id', v_apparatus_id,
      'status_changed', false,
      'status', 'out_of_service',
      'out_of_service_source', 'deficiency',
      'remaining_active_deficiency_count', v_remaining_active_deficiency_count,
      'reason', 'active_deficiencies_remaining'
    );
  end if;

  update public.apparatus
  set
    status = 'ready',
    out_of_service_source = null
  where id = v_apparatus_id;

  get diagnostics v_updated_count = row_count;

  if v_updated_count <> 1 then
    raise exception 'Apparatus OOS reconciliation failed: expected to update 1 apparatus row, updated %.', v_updated_count;
  end if;

  return jsonb_build_object(
    'apparatus_id', v_apparatus_id,
    'status_changed', true,
    'status', 'ready',
    'out_of_service_source', null,
    'remaining_active_deficiency_count', 0,
    'reason', 'returned_to_service'
  );
end;
$$;


revoke all on function public.reconcile_apparatus_oos_after_deficiency_resolution(uuid) from public;
revoke all on function public.reconcile_apparatus_oos_after_deficiency_resolution(uuid) from anon;
grant execute on function public.reconcile_apparatus_oos_after_deficiency_resolution(uuid) to authenticated;
