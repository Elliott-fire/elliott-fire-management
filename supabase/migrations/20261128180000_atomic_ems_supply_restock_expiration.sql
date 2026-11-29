create or replace function public.apply_ems_supply_transaction_with_expiration(
  p_transaction_type text,
  p_items jsonb,
  p_destination_type text default null,
  p_destination_apparatus_id uuid default null,
  p_destination_label text default null,
  p_notes text default null
)
returns table(transaction_id uuid, department_id uuid, transaction_type text, item_count integer, occurred_at timestamptz)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_result record;
  v_tracking_enabled boolean := false;
begin
  select * into v_result
  from public.apply_ems_supply_transaction(
    p_transaction_type, p_items, p_destination_type,
    p_destination_apparatus_id, p_destination_label, p_notes
  );
  if p_transaction_type = 'Restock' then
    select coalesce(d.ems_expiration_tracking_enabled, false)
      into v_tracking_enabled
    from public.departments d where d.id = v_result.department_id;
    if v_tracking_enabled then
      insert into public.ems_supply_batches (
        department_id, supply_item_id, quantity_received, quantity_remaining,
        expiration_date, received_at, storage_location, created_by_member_id
      )
      select v_result.department_id, (item ->> 'supply_item_id')::uuid,
        (item ->> 'quantity')::numeric(12,2), (item ->> 'quantity')::numeric(12,2),
        (item ->> 'expiration_date')::date, v_result.occurred_at, 'Supply Room',
        (select audm.member_id from public.auth_user_department_memberships audm
         where audm.auth_user_id = auth.uid() and audm.department_id = v_result.department_id
         order by audm.member_id limit 1)
      from jsonb_array_elements(p_items) item
      where nullif(btrim(item ->> 'expiration_date'), '') is not null;
    end if;
  end if;
  return query select v_result.transaction_id, v_result.department_id,
    v_result.transaction_type, v_result.item_count, v_result.occurred_at;
end;
$function$;
revoke all on function public.apply_ems_supply_transaction_with_expiration(text,jsonb,text,uuid,text,text) from public, anon;
grant execute on function public.apply_ems_supply_transaction_with_expiration(text,jsonb,text,uuid,text,text) to authenticated, service_role;