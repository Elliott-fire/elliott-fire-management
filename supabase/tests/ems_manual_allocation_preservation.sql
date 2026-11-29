-- Run with psql against a disposable test database after EMS foundation migrations.
-- All fixture writes are rolled back at the end.
begin;

do $test$
declare
  v_department_id uuid;
  v_member_id uuid;
  v_cycle_id uuid;
  v_requirement_set_id uuid;
  v_component_id uuid;
  v_topic_id uuid;
  v_source_record_id uuid := gen_random_uuid();
  v_source_id uuid;
  v_manual_allocation_id uuid;
  v_count integer;
begin
  select p.department_id,p.member_id,c.id,rs.id
    into v_department_id,v_member_id,v_cycle_id,v_requirement_set_id
  from public.ems_member_track_profiles p
  join public.ems_member_ce_cycles c on c.member_track_profile_id=p.id
  join public.ems_requirement_sets rs
    on rs.department_id=p.department_id
   and rs.authority=p.track
   and rs.certification_level=p.certification_level
   and rs.publication_status='published'
  join public.members m on m.id=p.member_id and m.department_id=p.department_id and m.active=true
  where p.effective_end_date is null
  order by p.effective_start_date desc
  limit 1;

  if v_member_id is null then
    raise notice 'Skipping manual allocation preservation test: no active EMS profile/cycle fixture exists.';
    return;
  end if;

  select c.id into v_component_id
  from public.ems_requirement_components c
  where c.requirement_set_id=v_requirement_set_id
  order by c.sort_order
  limit 1;

  select t.id into v_topic_id
  from public.ems_requirement_topics t
  where t.requirement_component_id=v_component_id
  order by t.sort_order
  limit 1;

  insert into public.ems_credit_sources (
    department_id,member_id,source_type,source_record_id,source_occurred_at,
    source_title,source_hours,ems_core_topic,approval_state,metadata_json
  ) values (
    v_department_id,v_member_id,'training_event_attendance',v_source_record_id,
    current_date,'Manual allocation preservation test',1.00,'cardiology','approved','{}'::jsonb
  ) returning id into v_source_id;

  insert into public.ems_credit_allocations (
    department_id,member_id,member_cycle_id,credit_source_id,requirement_set_id,
    requirement_component_id,requirement_topic_id,allocated_hours,allocation_status,
    allocation_reason,is_manual_override,rule_trace_json
  ) values (
    v_department_id,v_member_id,v_cycle_id,v_source_id,v_requirement_set_id,
    v_component_id,v_topic_id,1.00,'allocated','test_manual_override',true,
    jsonb_build_object('source','manual_test')
  ) returning id into v_manual_allocation_id;

  -- If a source disappears from the automatic source set, manual credit keeps it alive.
  perform * from public.replace_ems_auto_credit_accounting(
    v_department_id,v_member_id,v_member_id,'[]'::jsonb,'[]'::jsonb,'test-manual-preservation'
  );

  if not exists (select 1 from public.ems_credit_sources where id=v_source_id) then
    raise exception 'Manual source was deleted during automatic recalculation.';
  end if;
  if not exists (select 1 from public.ems_credit_allocations where id=v_manual_allocation_id and is_manual_override=true) then
    raise exception 'Manual allocation was deleted during automatic recalculation.';
  end if;

  -- The function uses transaction-scoped temp tables; clear them between test calls.
  execute 'drop table if exists pg_temp.tmp_ems_sources';
  execute 'drop table if exists pg_temp.tmp_ems_allocations';

  -- If the source is still present, a matching automatic allocation must not duplicate the manual one.
  perform * from public.replace_ems_auto_credit_accounting(
    v_department_id,v_member_id,v_member_id,
    jsonb_build_array(jsonb_build_object(
      'source_type','training_event_attendance',
      'source_record_id',v_source_record_id,
      'source_occurred_at',current_date,
      'source_title','Manual allocation preservation test',
      'source_hours',1.00,
      'training_category_id',null,
      'ems_core_topic','cardiology',
      'provider_name',null,
      'course_definition_id',null,
      'approval_state','approved',
      'metadata_json','{}'::jsonb
    )),
    jsonb_build_array(jsonb_build_object(
      'source_type','training_event_attendance',
      'source_record_id',v_source_record_id,
      'member_cycle_id',v_cycle_id,
      'requirement_set_id',v_requirement_set_id,
      'requirement_component_id',v_component_id,
      'requirement_topic_id',v_topic_id,
      'allocated_hours',1.00,
      'allocation_status','allocated',
      'allocation_reason','test_auto_duplicate',
      'rule_trace_json','{}'::jsonb
    )),
    'test-manual-preservation'
  );

  select count(*) into v_count
  from public.ems_credit_allocations
  where credit_source_id=v_source_id;

  if v_count <> 1 then
    raise exception 'Expected one manual allocation after recalculation; found %.',v_count;
  end if;
  if not exists (
    select 1 from public.ems_credit_allocations
    where credit_source_id=v_source_id and id=v_manual_allocation_id and is_manual_override=true
  ) then
    raise exception 'Manual allocation was not preserved as the authoritative allocation.';
  end if;
end
$test$;

rollback;
