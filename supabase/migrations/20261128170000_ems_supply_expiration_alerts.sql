begin;
create table if not exists public.ems_supply_expiration_alerts (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete cascade,
  supply_batch_id uuid not null references public.ems_supply_batches(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  milestone integer not null check (milestone in (30, 0)),
  expiration_date date not null,
  recipient_email text not null,
  supply_name text not null,
  department_name text not null,
  status text not null default 'pending' check (status in ('pending','sent','skipped')),
  attempts integer not null default 0,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (supply_batch_id, milestone)
);
create index if not exists ems_supply_expiration_alerts_pending_idx
  on public.ems_supply_expiration_alerts(created_at) where status='pending';
alter table public.ems_supply_expiration_alerts enable row level security;
revoke all on public.ems_supply_expiration_alerts from public, anon, authenticated, service_role;
grant select, insert, update on public.ems_supply_expiration_alerts to service_role;
create or replace function public.scan_ems_supply_expiration_alerts(p_limit integer default 500)
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare v_count integer;
begin
  if p_limit < 1 or p_limit > 1000 then raise exception 'Invalid EMS expiration scan limit'; end if;
  insert into public.ems_supply_expiration_alerts(
    department_id,supply_batch_id,member_id,milestone,expiration_date,recipient_email,supply_name,department_name
  )
  select b.department_id,b.id,m.id,
    case when b.expiration_date = (now() at time zone 'America/Chicago')::date + 30 then 30 else 0 end,
    b.expiration_date,btrim(m.email),s.item_name,d.name
  from public.ems_supply_batches b
  join public.ems_supply_items s on s.id=b.supply_item_id and s.department_id=b.department_id
  join public.departments d on d.id=b.department_id and d.ems_expiration_tracking_enabled=true
  join public.department_notification_recipients r on r.department_id=b.department_id
    and r.notification_type='ems_supply_low_stock' and r.active=true
  join public.members m on m.id=r.member_id and m.department_id=b.department_id and m.active=true
  where b.quantity_remaining>0 and b.expiration_date is not null
    and (b.expiration_date=(now() at time zone 'America/Chicago')::date+30
      or b.expiration_date<=(now() at time zone 'America/Chicago')::date)
    and m.email is not null and length(btrim(m.email))<=254
    and btrim(m.email) ~ '^[^[:space:]@<>,;]+@[^[:space:]@<>,;]+[.][^[:space:]@<>,;]+$'
  order by b.expiration_date,b.department_id,b.id
  limit p_limit
  on conflict (supply_batch_id,milestone) do nothing;
  get diagnostics v_count=row_count;
  insert into public.notifications(department_id,member_id,type,title,body,href)
  select a.department_id,a.member_id,'ems_supply_expiration',
    case when a.milestone=30 then 'EMS supply expires in 30 days' else 'EMS supply expired' end,
    a.supply_name || ' expires ' || to_char(a.expiration_date,'Mon DD, YYYY') || '. Check the EMS supply locker.',
    '/inventory/ems-expirations'
  from public.ems_supply_expiration_alerts a
  where a.created_at >= now() - interval '2 minutes' and a.status='pending'
    and not exists (select 1 from public.notifications n where n.member_id=a.member_id
      and n.type='ems_supply_expiration'
      and n.body=a.supply_name || ' expires ' || to_char(a.expiration_date,'Mon DD, YYYY') || '. Check the EMS supply locker.');
  return v_count;
end;
$$;
revoke all on function public.scan_ems_supply_expiration_alerts(integer) from public,anon,authenticated;
grant execute on function public.scan_ems_supply_expiration_alerts(integer) to service_role;
commit;