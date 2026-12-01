-- Add EMS-specific EXPIRED and MISSING outcomes to Red Oak ambulance checklist items.
-- Existing fire apparatus continue to use checked / deficiency / not_applicable.
-- The completion RPC is edited from its installed definition so existing Red Oak
-- Unit 141 and session-participant protections are preserved.

alter table public.apparatus_inspection_checklist_progress
  drop constraint if exists apparatus_inspection_checklist_progress_status_check;

alter table public.apparatus_inspection_checklist_progress
  add constraint apparatus_inspection_checklist_progress_status_check
  check (status in ('checked', 'deficiency', 'not_applicable', 'expired', 'missing'));

alter table public.apparatus_inspection_checklist_results
  drop constraint if exists apparatus_inspection_checklist_results_result_status_check;

alter table public.apparatus_inspection_checklist_results
  add constraint apparatus_inspection_checklist_results_result_status_check
  check (result_status in ('checked', 'deficiency', 'not_applicable', 'expired', 'missing'));

do $$
declare
  v_definition text;
  v_old text := 'and p.status in (''checked'', ''deficiency'', ''not_applicable'')';
  v_new text := 'and p.status in (''checked'', ''deficiency'', ''not_applicable'', ''expired'', ''missing'')';
begin
  select pg_get_functiondef(
    'public.complete_apparatus_check(uuid,text,text,integer,numeric)'::regprocedure
  )
  into v_definition;

  if position(v_old in v_definition) = 0 then
    raise exception 'Could not find the expected required-checklist status gate in complete_apparatus_check.';
  end if;

  execute replace(v_definition, v_old, v_new);
end;
$$;
