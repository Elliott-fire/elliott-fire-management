-- Meeting logs are independent of training events, training credit, and readiness calculations.
create table if not exists public.department_meetings (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null references public.departments(id) on delete cascade,
 title text not null check (length(btrim(title)) between 1 and 160),
 meeting_date date not null,
 start_time time not null,
 starts_at timestamptz not null,
 duration_minutes integer not null check (duration_minutes between 1 and 1440),
 description text,
 created_by uuid not null references public.members(id),
 created_at timestamptz not null default now()
);
create index if not exists department_meetings_department_starts_idx on public.department_meetings(department_id,starts_at desc);
create table if not exists public.department_meeting_attendance (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null references public.departments(id) on delete cascade,
 meeting_id uuid not null references public.department_meetings(id) on delete cascade,
 member_id uuid not null references public.members(id),
 created_at timestamptz not null default now(),
 unique(meeting_id,member_id)
);
create index if not exists department_meeting_attendance_department_member_idx on public.department_meeting_attendance(department_id,member_id);
alter table public.department_meetings enable row level security;
alter table public.department_meeting_attendance enable row level security;
grant select,insert on public.department_meetings to authenticated;
grant select,insert on public.department_meeting_attendance to authenticated;
grant all on public.department_meetings to service_role;
grant all on public.department_meeting_attendance to service_role;

create policy department_meetings_select_member on public.department_meetings for select to authenticated using (
 auth.uid() is not null and exists(select 1 from public.members m where m.department_id=department_meetings.department_id and coalesce(m.active,false)=true and (m.auth_user_id=auth.uid() or lower(m.email)=lower(coalesce(auth.email(),''))))
);
create policy department_meetings_insert_member on public.department_meetings for insert to authenticated with check (
 auth.uid() is not null and exists(select 1 from public.members m where m.id=department_meetings.created_by and m.department_id=department_meetings.department_id and coalesce(m.active,false)=true and (m.auth_user_id=auth.uid() or lower(m.email)=lower(coalesce(auth.email(),''))))
);
create policy department_meeting_attendance_select_member on public.department_meeting_attendance for select to authenticated using (
 auth.uid() is not null and exists(select 1 from public.members m where m.department_id=department_meeting_attendance.department_id and coalesce(m.active,false)=true and (m.auth_user_id=auth.uid() or lower(m.email)=lower(coalesce(auth.email(),''))))
);
create policy department_meeting_attendance_insert_member on public.department_meeting_attendance for insert to authenticated with check (
 auth.uid() is not null
 and exists(select 1 from public.members actor where actor.department_id=department_meeting_attendance.department_id and coalesce(actor.active,false)=true and (actor.auth_user_id=auth.uid() or lower(actor.email)=lower(coalesce(auth.email(),''))))
 and exists(select 1 from public.department_meetings meeting where meeting.id=department_meeting_attendance.meeting_id and meeting.department_id=department_meeting_attendance.department_id)
 and exists(select 1 from public.members attendee where attendee.id=department_meeting_attendance.member_id and attendee.department_id=department_meeting_attendance.department_id and coalesce(attendee.active,false)=true)
);

create or replace function public.create_department_meeting(p_department_id uuid,p_title text,p_meeting_date date,p_start_time time,p_starts_at timestamptz,p_duration_minutes integer,p_description text default null,p_attendee_member_ids uuid[] default '{}'::uuid[])
returns uuid language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_creator_id uuid; v_meeting_id uuid;
begin
 if auth.uid() is null then raise exception 'You must be signed in to log a department meeting.'; end if;
 select m.id into v_creator_id from public.members m where m.department_id=p_department_id and coalesce(m.active,false)=true and (m.auth_user_id=auth.uid() or lower(m.email)=lower(coalesce(auth.email(),''))) order by case when m.auth_user_id=auth.uid() then 0 else 1 end limit 1;
 if v_creator_id is null then raise exception 'Your active department membership could not be verified.'; end if;
 if p_title is null or length(btrim(p_title))=0 or length(p_title)>160 then raise exception 'Enter a meeting name (160 characters or fewer).'; end if;
 if p_meeting_date is null or p_start_time is null or p_starts_at is null then raise exception 'Enter a meeting date and start time.'; end if;
 if p_duration_minutes is null or p_duration_minutes<1 or p_duration_minutes>1440 then raise exception 'Meeting length must be between 1 minute and 24 hours.'; end if;
 if exists(select 1 from unnest(coalesce(p_attendee_member_ids,'{}'::uuid[])) attendee_id left join public.members attendee on attendee.id=attendee_id and attendee.department_id=p_department_id and coalesce(attendee.active,false)=true where attendee.id is null) then raise exception 'One or more selected attendees are not active members of this department.'; end if;
 insert into public.department_meetings(department_id,title,meeting_date,start_time,starts_at,duration_minutes,description,created_by) values(p_department_id,btrim(p_title),p_meeting_date,p_start_time,p_starts_at,p_duration_minutes,nullif(btrim(p_description),''),v_creator_id) returning id into v_meeting_id;
 insert into public.department_meeting_attendance(department_id,meeting_id,member_id) select p_department_id,v_meeting_id,attendee_id from (select distinct unnest(coalesce(p_attendee_member_ids,'{}'::uuid[])) as attendee_id) selected;
 return v_meeting_id;
end; $$;
revoke all on function public.create_department_meeting(uuid,text,date,time,timestamptz,integer,text,uuid[]) from public,anon;
grant execute on function public.create_department_meeting(uuid,text,timestamptz,integer,text,uuid[]) to authenticated;
