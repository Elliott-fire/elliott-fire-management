alter table public.deficiencies
  add column if not exists checklist_item_id uuid
  references public.apparatus_inspection_checklist_items (id)
  on delete set null;

create index if not exists deficiencies_checklist_item_id_idx
  on public.deficiencies (checklist_item_id);