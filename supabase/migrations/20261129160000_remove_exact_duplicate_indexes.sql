-- Remove exact duplicate indexes identified by the Supabase performance advisor.
-- Keep the established index names that have active usage in Production.
-- None of the removed indexes backs a constraint; the equivalent index remains.

drop index if exists public.idx_deficiencies_fire_hose_id;
drop index if exists public.pie_equipment_assignments_equipment_id_idx;
drop index if exists public.pie_equipment_assignments_one_open_per_equipment_idx;
