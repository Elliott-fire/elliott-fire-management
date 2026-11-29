-- EMS Preview release repair.
-- Idempotent department-scoped requirement initialization, cycle initialization,
-- and protection of manual allocations during automatic recalculation.
begin;

-- Ensure every department has the requirement profiles that the EMS tracker expects.
with seeded_sets as (
  insert into public.ems_requirement_sets (
    department_id, authority, certification_level, version_label,
    publication_status, source_citation, effective_start_date, total_required_hours, notes
  )
  select d.id, seed.authority, seed.level, '2026-initial', 'published',
    seed.source, date '2026-01-01', seed.total_hours, seed.notes
  from public.departments d
  cross join (values
    ('iowa','emr',8.0::numeric,'Iowa EMS initial requirements',''),
    ('iowa','emt',20.0::numeric,'Iowa EMS initial requirements',''),
    ('iowa','aemt',25.0::numeric,'Iowa EMS initial requirements',''),
    ('iowa','paramedic',30.0::numeric,'Iowa EMS initial requirements',''),
    ('nremt','emr',16.0::numeric,'National Registry/NCCP initial requirements','Local/State and Individual component distribution requires authoritative verification.'),
    ('nremt','emt',40.0::numeric,'National Registry/NCCP initial requirements','Local/State and Individual component distribution requires authoritative verification.'),
    ('nremt','aemt',50.0::numeric,'National Registry/NCCP initial requirements','Local/State and Individual component distribution requires authoritative verification.'),
    ('nremt','paramedic',60.0::numeric,'National Registry/NCCP initial requirements','Local/State and Individual component distribution requires authoritative verification.')
  ) seed(authority,level,total_hours,source,notes)
  on conflict (department_id,authority,certification_level,version_label) do nothing
  returning id,department_id,authority,certification_level
),
all_sets as (
  select id,department_id,authority,certification_level from seeded_sets
  union
  select id,department_id,authority,certification_level
  from public.ems_requirement_sets where version_label='2026-initial'
),
seeded_components as (
  insert into public.ems_requirement_components (
    department_id,requirement_set_id,component_code,component_name,sort_order,
    required_hours,pediatric_required,pediatric_min_hours,active
  )
  select s.department_id,s.id,c.code,c.name,c.sort_order,c.required_hours,
    c.pediatric_required,c.pediatric_min_hours,true
  from all_sets s
  join (values
    ('iowa','core','Iowa Core Topics',1,null::numeric,false,null::numeric),
    ('nremt','national_component','National Component',1,null::numeric,true,null::numeric),
    ('nremt','local_state_component','Local/State Component',2,null::numeric,false,null::numeric),
    ('nremt','individual_component','Individual Component',3,null::numeric,false,null::numeric)
  ) c(authority,code,name,sort_order,required_hours,pediatric_required,pediatric_min_hours)
    on c.authority=s.authority
  on conflict (requirement_set_id,component_code) do nothing
  returning id,department_id,requirement_set_id,component_code
),
all_components as (
  select id,department_id,requirement_set_id,component_code from seeded_components
  union
  select c.id,c.department_id,c.requirement_set_id,c.component_code
  from public.ems_requirement_components c
  join all_sets s on s.id=c.requirement_set_id
)
insert into public.ems_requirement_topics (
  department_id,requirement_component_id,topic_code,topic_name,sort_order,
  required_hours,pediatric_applicable,active
)
select c.department_id,c.id,t.code,t.name,t.sort_order,req.hours,
  c.component_code='national_component',true
from all_components c
join public.ems_requirement_sets rs on rs.id=c.requirement_set_id
join (values
  ('airway_respirations_ventilations','Airway, Respirations, Ventilations',1),
  ('cardiology','Cardiology',2),('trauma','Trauma',3),('medical','Medical',4),('operations','Operations',5)
) t(code,name,sort_order) on true
cross join lateral (
  select case
    when rs.certification_level='emr' and t.code='airway_respirations_ventilations' then 1.0
    when rs.certification_level='emr' and t.code='cardiology' then 2.0
    when rs.certification_level='emr' and t.code='trauma' then 1.0
    when rs.certification_level='emr' and t.code='medical' then 2.5
    when rs.certification_level='emr' and t.code='operations' then 1.0
    when rs.certification_level='emt' and t.code='airway_respirations_ventilations' then 4.0
    when rs.certification_level='emt' and t.code='cardiology' then 5.0
    when rs.certification_level='emt' and t.code='trauma' then 3.0
    when rs.certification_level='emt' and t.code='medical' then 6.0
    when rs.certification_level='emt' and t.code='operations' then 2.0
    when rs.certification_level='aemt' and t.code='airway_respirations_ventilations' then 5.0
    when rs.certification_level='aemt' and t.code='cardiology' then 6.0
    when rs.certification_level='aemt' and t.code='trauma' then 4.0
    when rs.certification_level='aemt' and t.code='medical' then 7.0
    when rs.certification_level='aemt' and t.code='operations' then 3.0
    when rs.certification_level='paramedic' and t.code='airway_respirations_ventilations' then 6.0
    when rs.certification_level='paramedic' and t.code='cardiology' then 7.0
    when rs.certification_level='paramedic' and t.code='trauma' then 5.0
    when rs.certification_level='paramedic' and t.code='medical' then 8.0
    when rs.certification_level='paramedic' and t.code='operations' then 4.0
    else null
  end as hours
) req
where (
  (rs.authority='iowa' and c.component_code='core')
  or (rs.authority='nremt' and c.component_code='national_component')
)
on conflict (requirement_component_id,topic_code) do nothing;

-- Current Iowa requirement version effective 2026-11-01.
insert into public.ems_requirement_sets (
  department_id,authority,certification_level,version_label,publication_status,
  source_citation,effective_start_date,total_required_hours,notes
)
select d.id,'iowa',v.level,'2026-iowa-nov1','published',
  'Iowa EMS requirements effective November 1, 2026, supplied by department administrator',
  date '2026-11-01',v.total_hours,'Iowa EMR, EMT, AEMT and Paramedic update; historical versions and NREMT unchanged.'
from public.departments d
cross join (values ('emr',9),('emt',22),('aemt',28),('paramedic',34)) v(level,total_hours)
on conflict (department_id,authority,certification_level,version_label) do nothing;

insert into public.ems_requirement_components (
  department_id,requirement_set_id,component_code,component_name,sort_order,
  required_hours,pediatric_required,pediatric_min_hours,active
)
select s.department_id,s.id,'core','Iowa Core',0,s.total_required_hours,true,v.pediatric_hours,true
from public.ems_requirement_sets s
join (values ('emr',1),('emt',2),('aemt',3),('paramedic',4)) v(level,pediatric_hours)
  on v.level=s.certification_level
where s.authority='iowa' and s.version_label='2026-iowa-nov1'
on conflict (requirement_set_id,component_code) do nothing;

insert into public.ems_requirement_topics (
  department_id,requirement_component_id,topic_code,topic_name,sort_order,
  required_hours,pediatric_applicable,active
)
select c.department_id,c.id,t.code,t.name,t.sort_order,
  case s.certification_level
    when 'emr' then t.emr when 'emt' then t.emt
    when 'aemt' then t.aemt when 'paramedic' then t.paramedic end,
  t.code='pediatric',true
from public.ems_requirement_components c
join public.ems_requirement_sets s on s.id=c.requirement_set_id
cross join (values
  ('airway_respirations_ventilations','Airway, Respirations, Ventilations',1,1.5,4,5,6),
  ('cardiology','Cardiology',2,2,5,6,7),('trauma','Trauma',3,1,3,4,5),
  ('medical','Medical',4,2.5,6,7,8),('operations','Operations',5,1,2,3,4),
  ('pediatric','Pediatric',6,1,2,3,4)
) t(code,name,sort_order,emr,emt,aemt,paramedic)
where s.authority='iowa' and s.version_label='2026-iowa-nov1'
  and c.component_code='core'
on conflict (requirement_component_id,topic_code) do nothing;

-- Iowa CCP and simplified NREMT Paramedic Phase 1 profiles.
alter table public.ems_requirement_sets
  drop constraint if exists ems_requirement_sets_certification_level_check;
alter table public.ems_requirement_sets
  add constraint ems_requirement_sets_certification_level_check
  check (certification_level in ('emr','emt','aemt','paramedic') or (authority='iowa' and certification_level='ccp'));

alter table public.ems_member_track_profiles
  drop constraint if exists ems_member_track_profiles_certification_level_check;
alter table public.ems_member_track_profiles
  add constraint ems_member_track_profiles_certification_level_check
  check (certification_level in ('emr','emt','aemt','paramedic') or (track='iowa' and certification_level='ccp'));

insert into public.ems_requirement_sets (
  department_id,authority,certification_level,version_label,publication_status,
  source_citation,effective_start_date,total_required_hours,notes
)
select d.id,v.authority,v.level,v.version_label,'published',
  'Redline HQ Phase 1 requirements supplied by department administrator',
  current_date,v.total_hours,
  'Phase 1 Iowa CCP 46 hours; simplified NREMT Paramedic 30 hours.'
from public.departments d
cross join (values
  ('iowa','ccp','2026-ccp-phase1',46),
  ('nremt','paramedic','2026-paramedic-30',30)
) v(authority,level,version_label,total_hours)
on conflict (department_id,authority,certification_level,version_label) do nothing;

-- Add the required components and topic maps for the Phase 1 CCP / NREMT Paramedic profiles.
insert into public.ems_requirement_components (
  department_id,requirement_set_id,component_code,component_name,sort_order,
  required_hours,pediatric_required,active
)
select s.department_id,s.id,
  case when s.authority='iowa' then 'core' else 'national_component' end,
  case when s.authority='iowa' then 'Iowa Core' else 'National Component' end,
  0,s.total_required_hours,s.authority='iowa',true
from public.ems_requirement_sets s
where (s.authority='iowa' and s.certification_level='ccp' and s.version_label='2026-ccp-phase1')
   or (s.authority='nremt' and s.certification_level='paramedic' and s.version_label='2026-paramedic-30')
on conflict (requirement_set_id,component_code) do nothing;

insert into public.ems_requirement_components (
  department_id,requirement_set_id,component_code,component_name,sort_order,required_hours,active
)
select s.department_id,s.id,v.code,v.name,v.sort_order,0,true
from public.ems_requirement_sets s
cross join (values
  ('local_state_component','Local/State Component',1),
  ('individual_component','Individual Component',2)
) v(code,name,sort_order)
where s.authority='nremt' and s.certification_level='paramedic' and s.version_label='2026-paramedic-30'
on conflict (requirement_set_id,component_code) do nothing;

insert into public.ems_requirement_topics (
  department_id,requirement_component_id,topic_code,topic_name,sort_order,
  required_hours,pediatric_applicable,active
)
select c.department_id,c.id,t.code,t.name,t.sort_order,t.hours,t.code='pediatric',true
from public.ems_requirement_components c
join public.ems_requirement_sets s on s.id=c.requirement_set_id
cross join (values
  ('airway_respirations_ventilations','Airway, Respirations, Ventilations',1,6.0::numeric),
  ('cardiology','Cardiology',2,7.0::numeric),('trauma','Trauma',3,5.0::numeric),
  ('medical','Medical',4,8.0::numeric),('operations','Operations',5,4.0::numeric),
  ('pediatric','Pediatric',6,4.0::numeric),('critical_care_paramedic','Critical Care Paramedic',7,12.0::numeric)
) t(code,name,sort_order,hours)
where s.authority='iowa' and s.certification_level='ccp' and s.version_label='2026-ccp-phase1'
  and c.component_code='core'
on conflict (requirement_component_id,topic_code) do nothing;

insert into public.ems_requirement_topics (
  department_id,requirement_component_id,topic_code,topic_name,sort_order,
  required_hours,pediatric_applicable,active
)
select c.department_id,c.id,t.code,t.name,t.sort_order,t.hours,false,true
from public.ems_requirement_components c
join public.ems_requirement_sets s on s.id=c.requirement_set_id
cross join (values
  ('airway_respirations_ventilations','Airway, Respirations, Ventilations',1,6.0::numeric),
  ('cardiology','Cardiology',2,7.0::numeric),('trauma','Trauma',3,5.0::numeric),
  ('medical','Medical',4,8.0::numeric),('operations','Operations',5,4.0::numeric)
) t(code,name,sort_order,hours)
where s.authority='nremt' and s.certification_level='paramedic'
  and s.version_label='2026-paramedic-30' and c.component_code='national_component'
on conflict (requirement_component_id,topic_code) do nothing;

-- Preserve the Phase 1 certification/topic constraints across clean environments.
alter table public.certifications
  drop constraint if exists certifications_ems_certification_level_valid;
alter table public.certifications
  add constraint certifications_ems_certification_level_valid
  check (ems_certification_level is null
    or ems_certification_level in ('emr','emt','aemt','paramedic')
    or (ems_authority='iowa' and ems_certification_level='ccp'));

alter table public.training_events
  drop constraint if exists training_events_ems_core_topic_check;
alter table public.training_events
  add constraint training_events_ems_core_topic_check
  check (ems_core_topic is null or ems_core_topic in (
    'airway_respirations_ventilations','cardiology','trauma','medical',
    'operations','pediatric','critical_care_paramedic','other'
  ));

alter table public.training_outside_submissions
  drop constraint if exists training_outside_submissions_ems_core_topic_check;
alter table public.training_outside_submissions
  add constraint training_outside_submissions_ems_core_topic_check
  check (ems_core_topic is null or ems_core_topic in (
    'airway_respirations_ventilations','cardiology','trauma','medical',
    'operations','pediatric','critical_care_paramedic','other'
  ));

-- Initialize missing per-profile renewal cycles; never rewrite existing cycle history.
insert into public.ems_member_ce_cycles (
  department_id,member_track_profile_id,cycle_start_date,cycle_end_date,cycle_status,basis_expiration_date
)
select p.department_id,p.id,p.effective_start_date,p.expiration_date,
  case when p.track_status='active' and p.expiration_date>=current_date then 'open' else 'closed' end,
  p.expiration_date
from public.ems_member_track_profiles p
where p.effective_end_date is null
  and p.effective_start_date is not null
  and p.expiration_date is not null
  and p.expiration_date>=p.effective_start_date
  and not exists (
    select 1 from public.ems_member_ce_cycles c
    where c.member_track_profile_id=p.id
      and c.cycle_start_date=p.effective_start_date
      and c.cycle_end_date=p.expiration_date
  )
on conflict (member_track_profile_id,cycle_start_date,cycle_end_date) do nothing;

-- Department-scoped permission controls cycle management.
drop policy if exists ems_member_ce_cycles_manage_by_role on public.ems_member_ce_cycles;
create policy ems_member_ce_cycles_manage_by_role
on public.ems_member_ce_cycles for all to authenticated
using (
  public.member_has_app_permission(department_id,'ems_certification_tracking_management')
  or public.member_has_app_permission(department_id,'ems_management')
)
with check (
  public.member_has_app_permission(department_id,'ems_certification_tracking_management')
  or public.member_has_app_permission(department_id,'ems_management')
);

-- Persist department-scoped, reproducible EMS CE report snapshots.
create table if not exists public.ems_report_snapshots (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  snapshot_date date not null,
  snapshot_version text not null default 'ems-ce-v1',
  snapshot_json jsonb not null,
  generated_at timestamptz not null default now(),
  constraint ems_report_snapshots_department_member_date_key
    unique (department_id,member_id,snapshot_date)
);

create index if not exists ems_report_snapshots_department_date_idx
  on public.ems_report_snapshots(department_id,snapshot_date desc);

alter table public.ems_report_snapshots enable row level security;
revoke all on public.ems_report_snapshots from anon,authenticated;
grant all on public.ems_report_snapshots to service_role;

-- Protect manual overrides when the server rebuilds automatic allocations.
create or replace function public.replace_ems_auto_credit_accounting(
  p_department_id uuid,
  p_member_id uuid,
  p_requested_by uuid,
  p_sources jsonb,
  p_allocations jsonb,
  p_allocator_version text default 'ems-persistent-v1'
)
returns table(source_count integer, allocation_count integer)
language plpgsql
security definer
set search_path=public
as $function$
declare
  v_source_count integer;
  v_allocation_count integer;
begin
  if not exists (
    select 1 from public.members m
    where m.id=p_member_id and m.department_id=p_department_id and coalesce(m.active,false)=true
  ) then
    raise exception 'Validation error: target member not found in department.';
  end if;

  create temporary table tmp_ems_sources (
    source_type text not null, source_record_id uuid not null, source_occurred_at date not null,
    source_title text not null, source_hours numeric(6,2) not null, training_category_id uuid,
    ems_core_topic text, provider_name text, course_definition_id uuid,
    approval_state text not null, metadata_json jsonb not null
  ) on commit drop;

  if p_sources is not null and jsonb_typeof(p_sources)='array' and jsonb_array_length(p_sources)>0 then
    insert into tmp_ems_sources
    select x.source_type,x.source_record_id,x.source_occurred_at,x.source_title,x.source_hours,
      x.training_category_id,x.ems_core_topic,x.provider_name,x.course_definition_id,
      x.approval_state,coalesce(x.metadata_json,'{}'::jsonb)
    from jsonb_to_recordset(p_sources) as x(
      source_type text,source_record_id uuid,source_occurred_at date,source_title text,
      source_hours numeric(6,2),training_category_id uuid,ems_core_topic text,
      provider_name text,course_definition_id uuid,approval_state text,metadata_json jsonb
    );
  end if;

  create temporary table tmp_ems_allocations (
    source_type text not null,source_record_id uuid not null,member_cycle_id uuid,
    requirement_set_id uuid not null,requirement_component_id uuid,requirement_topic_id uuid,
    allocated_hours numeric(6,2) not null,allocation_status text not null,
    allocation_reason text,rule_trace_json jsonb not null
  ) on commit drop;

  if p_allocations is not null and jsonb_typeof(p_allocations)='array' and jsonb_array_length(p_allocations)>0 then
    insert into tmp_ems_allocations
    select x.source_type,x.source_record_id,x.member_cycle_id,x.requirement_set_id,
      x.requirement_component_id,x.requirement_topic_id,x.allocated_hours,x.allocation_status,
      x.allocation_reason,coalesce(x.rule_trace_json,'{}'::jsonb)
    from jsonb_to_recordset(p_allocations) as x(
      source_type text,source_record_id uuid,member_cycle_id uuid,requirement_set_id uuid,
      requirement_component_id uuid,requirement_topic_id uuid,allocated_hours numeric(6,2),
      allocation_status text,allocation_reason text,rule_trace_json jsonb
    );
  end if;

  delete from public.ems_credit_sources ecs
  where ecs.department_id=p_department_id and ecs.member_id=p_member_id
    and ecs.source_type in ('training_event_attendance','training_outside_submission')
    and not exists (
      select 1 from tmp_ems_sources ts
      where ts.source_type=ecs.source_type and ts.source_record_id=ecs.source_record_id
    )
    and not exists (
      select 1 from public.ems_credit_allocations manual
      where manual.credit_source_id=ecs.id and manual.is_manual_override=true
    );

  insert into public.ems_credit_sources (
    department_id,member_id,source_type,source_record_id,source_occurred_at,source_title,
    source_hours,training_category_id,ems_core_topic,provider_name,course_definition_id,
    approval_state,metadata_json,created_by,created_at,updated_at
  )
  select p_department_id,p_member_id,ts.source_type,ts.source_record_id,ts.source_occurred_at,
    ts.source_title,ts.source_hours,ts.training_category_id,ts.ems_core_topic,ts.provider_name,
    ts.course_definition_id,ts.approval_state,ts.metadata_json,p_requested_by,now(),now()
  from tmp_ems_sources ts
  on conflict (department_id,member_id,source_type,source_record_id)
  do update set source_occurred_at=excluded.source_occurred_at,source_title=excluded.source_title,
    source_hours=excluded.source_hours,training_category_id=excluded.training_category_id,
    ems_core_topic=excluded.ems_core_topic,provider_name=excluded.provider_name,
    course_definition_id=excluded.course_definition_id,approval_state=excluded.approval_state,
    metadata_json=excluded.metadata_json,updated_at=now();

  delete from public.ems_credit_allocations a
  using public.ems_credit_sources s
  where a.credit_source_id=s.id and s.department_id=p_department_id and s.member_id=p_member_id
    and s.source_type in ('training_event_attendance','training_outside_submission')
    and a.is_manual_override=false;

  insert into public.ems_credit_allocations (
    department_id,member_id,member_cycle_id,credit_source_id,requirement_set_id,
    requirement_component_id,requirement_topic_id,allocated_hours,allocation_status,
    allocation_reason,allocator_version,rule_trace_json,is_manual_override,created_at,updated_at
  )
  select p_department_id,p_member_id,ta.member_cycle_id,s.id,ta.requirement_set_id,
    ta.requirement_component_id,ta.requirement_topic_id,ta.allocated_hours,ta.allocation_status,
    ta.allocation_reason,coalesce(nullif(btrim(p_allocator_version),''),'ems-persistent-v1'),
    ta.rule_trace_json,false,now(),now()
  from tmp_ems_allocations ta
  join public.ems_credit_sources s
    on s.department_id=p_department_id and s.member_id=p_member_id
   and s.source_type=ta.source_type and s.source_record_id=ta.source_record_id
  where not exists (
    select 1 from public.ems_credit_allocations manual
    where manual.credit_source_id=s.id and manual.is_manual_override=true
      and manual.requirement_set_id=ta.requirement_set_id
      and manual.member_cycle_id is not distinct from ta.member_cycle_id
  );

  select count(*)::integer into v_source_count from public.ems_credit_sources s
  where s.department_id=p_department_id and s.member_id=p_member_id
    and s.source_type in ('training_event_attendance','training_outside_submission');
  select count(*)::integer into v_allocation_count from public.ems_credit_allocations a
  where a.department_id=p_department_id and a.member_id=p_member_id;
  return query select v_source_count,v_allocation_count;
end;
$function$;

revoke all on function public.replace_ems_auto_credit_accounting(uuid,uuid,uuid,jsonb,jsonb,text) from public,anon;
grant execute on function public.replace_ems_auto_credit_accounting(uuid,uuid,uuid,jsonb,jsonb,text) to authenticated;

commit;
