alter table public.deficiencies
  add column if not exists marked_out_of_service boolean not null default false,
  add column if not exists out_of_service_marked_by uuid references public.members(id) on delete set null,
  add column if not exists out_of_service_marked_at timestamptz;

alter table public.deficiencies
  drop constraint if exists deficiencies_oos_marker_consistency_check;

alter table public.deficiencies
  add constraint deficiencies_oos_marker_consistency_check
  check (
    (marked_out_of_service = false and out_of_service_marked_by is null and out_of_service_marked_at is null)
    or
    (marked_out_of_service = true and out_of_service_marked_at is not null)
  );

create index if not exists deficiencies_marked_out_of_service_idx
  on public.deficiencies (apparatus_id, marked_out_of_service)
  where marked_out_of_service = true;
