-- These SECURITY DEFINER RPCs are not called directly by the current app.
-- Registration still uses validate_department_registration_candidate(), which
-- invokes resolve_department_registration_code() as its function owner.
-- Keep service_role access while removing unnecessary authenticated RPC access.
revoke execute on function public.apparatus_checklist_required(uuid, uuid) from authenticated;
revoke execute on function public.resolve_department_registration_code(text) from authenticated;
