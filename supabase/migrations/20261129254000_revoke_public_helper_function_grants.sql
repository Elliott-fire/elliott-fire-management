-- These helper functions are used internally by server-side RPCs or by
-- the deficiencies table's column default. They are not public API endpoints.
-- Remove inherited PUBLIC/anon execution while preserving the permissions
-- required by authenticated deficiency inserts and service-role operations.

revoke execute on function public.build_department_registration_code(text)
  from public, anon, authenticated;
grant execute on function public.build_department_registration_code(text)
  to service_role;

revoke execute on function public.generate_deficiency_number()
  from public, anon;
grant execute on function public.generate_deficiency_number()
  to authenticated, service_role;
