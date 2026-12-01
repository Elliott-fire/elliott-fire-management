-- Administrative physical tracking only. No medical documents or clearance details are stored.
create table if not exists public.member_physical_records (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  physical_date date not null,
  location text not null check (length(btrim(location)) between 1 and 160),
  doctor text not null check (length(btrim(doctor)) between 1 and 160),
  created_by uuid references public.members(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists member_physical_records_department_date_idx
  on public.member_physical_records (department_id, physical_date desc);
create index if not exists member_physical_records_department_member_idx
  on public.member_physical_records (department_id, member_id, physical_date desc);

alter table public.member_physical_records enable row level security;

revoke all on table public.member_physical_records from public, anon, authenticated;
grant select, insert on table public.member_physical_records to authenticated;
grant all on table public.member_physical_records to service_role;

create policy "Personnel managers can view department physical records"
  on public.member_physical_records
  for select
  to authenticated
  using (public.can_manage_personnel(department_id));

create policy "Personnel managers can add department physical records"
  on public.member_physical_records
  for insert
  to authenticated
  with check (
    public.can_manage_personnel(department_id)
    and exists (
      select 1
      from public.members m
      where m.id = member_physical_records.member_id
        and m.department_id = member_physical_records.department_id
    )
  );
