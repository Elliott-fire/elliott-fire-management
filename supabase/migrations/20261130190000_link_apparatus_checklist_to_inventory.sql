-- Link apparatus checklist entries to the existing inventory record for the item.
-- Supports the three inventory modules used by Red Oak's apparatus equipment list.
alter table public.apparatus_inspection_checklist_items
  add column if not exists misc_fire_equipment_id uuid references public.misc_fire_equipment(id) on delete set null,
  add column if not exists pie_equipment_id uuid references public.pie_equipment(id) on delete set null,
  add column if not exists ground_ladder_id uuid references public.ground_ladders(id) on delete set null;

create index if not exists apparatus_checklist_misc_equipment_idx
  on public.apparatus_inspection_checklist_items (misc_fire_equipment_id)
  where misc_fire_equipment_id is not null;

create index if not exists apparatus_checklist_pie_equipment_idx
  on public.apparatus_inspection_checklist_items (pie_equipment_id)
  where pie_equipment_id is not null;

create index if not exists apparatus_checklist_ground_ladder_idx
  on public.apparatus_inspection_checklist_items (ground_ladder_id)
  where ground_ladder_id is not null;
