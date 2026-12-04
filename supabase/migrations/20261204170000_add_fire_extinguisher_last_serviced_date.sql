alter table public.fire_extinguishers
  add column if not exists last_serviced_date date;

comment on column public.fire_extinguishers.last_serviced_date is
  'Most recent date the fire extinguisher was serviced; no next-service schedule is tracked here.';