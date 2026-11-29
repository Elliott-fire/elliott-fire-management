-- The Production and Preview gas-monitor assignment rows were audited and
-- already satisfy these constraints. Validate them so PostgreSQL enforces
-- the same rules against existing rows as well as future writes.

alter table public.gas_monitor_assignments
  validate constraint gas_monitor_assignments_assignment_type_check;

alter table public.gas_monitor_assignments
  validate constraint gas_monitor_assignments_check;
