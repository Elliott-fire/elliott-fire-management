-- Restore the PIE equipment assignment values used by the current application.
-- Production drifted from the original migration and Maple Ridge Preview:
-- it accepted "Member" but rejected "Equipment", even though the PIE form
-- exposes Equipment / Station / Apparatus / Unassigned.

alter table public.pie_equipment_assignments
  drop constraint if exists pie_equipment_assignments_assignment_type_check,
  drop constraint if exists pie_equipment_assignments_check;

alter table public.pie_equipment_assignments
  add constraint pie_equipment_assignments_assignment_type_check
    check (assignment_type in ('Apparatus', 'Station', 'Equipment', 'Unassigned')),
  add constraint pie_equipment_assignments_check
    check (
      (assignment_type = 'Apparatus'
        and apparatus_id is not null
        and station_name is null
        and equipment_reference is null)
      or (assignment_type = 'Station'
        and apparatus_id is null
        and station_name is not null
        and btrim(station_name) <> ''
        and equipment_reference is null)
      or (assignment_type = 'Equipment'
        and apparatus_id is null
        and station_name is null
        and equipment_reference is not null
        and btrim(equipment_reference) <> '')
      or (assignment_type = 'Unassigned'
        and apparatus_id is null
        and station_name is null
        and equipment_reference is null)
    );
