-- Remove the last email-based read policies from department training setup data.
drop policy if exists training_categories_select_by_department on public.training_categories;
create policy training_categories_select_by_department
on public.training_categories for select to authenticated
using (exists (
  select 1 from public.members m
  where m.department_id = training_categories.department_id
    and m.auth_user_id = auth.uid()
    and m.active is true
));

drop policy if exists training_facilities_select_by_department_member on public.training_facilities;
create policy training_facilities_select_by_department_member
on public.training_facilities for select to authenticated
using (exists (
  select 1 from public.members m
  where m.department_id = training_facilities.department_id
    and m.auth_user_id = auth.uid()
    and m.active is true
));

drop policy if exists training_requirements_select_by_department on public.training_requirements;
create policy training_requirements_select_by_department
on public.training_requirements for select to authenticated
using (exists (
  select 1 from public.members m
  where m.department_id = training_requirements.department_id
    and m.auth_user_id = auth.uid()
    and m.active is true
));
