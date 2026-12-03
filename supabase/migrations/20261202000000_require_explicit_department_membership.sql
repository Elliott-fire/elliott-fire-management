-- Require an authenticated, explicitly linked department membership.
-- This removes the legacy email-based fallback from department visibility.
DROP POLICY IF EXISTS departments_select_by_member ON public.departments;

CREATE POLICY departments_select_by_active_membership
  ON public.departments
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.auth_user_department_memberships AS audm
      WHERE audm.auth_user_id = (SELECT auth.uid())
        AND audm.department_id = departments.id
    )
  );
