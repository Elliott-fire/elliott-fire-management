-- Make Deficiency and Maintenance files private. Public bucket reads bypass
-- storage.objects SELECT policies, so the existing department/member checks
-- must apply to every read through signed URLs.
update storage.buckets
set public = false
where id = 'deficiency-photos';

-- A user may read a Deficiency photo only when the parent Deficiency row is
-- visible to that user under the normal Deficiency RLS policy. Maintenance
-- objects use the parent Maintenance record's department-scoped SELECT policy.
drop policy if exists authenticated_can_view_deficiency_photos on storage.objects;
create policy authenticated_can_view_deficiency_photos
on storage.objects for select to authenticated
using (
  bucket_id = 'deficiency-photos'
  and (
    (
      split_part(name, '/', 2) = 'maintenance'
      and exists (
        select 1
        from public.maintenance_records mr
        where mr.id::text = split_part(name, '/', 3)
          and mr.department_id::text = split_part(name, '/', 1)
      )
    )
    or (
      split_part(name, '/', 2) <> 'maintenance'
      and (
        exists (
          select 1
          from public.deficiencies d
          where d.id::text = split_part(name, '/', 2)
            and d.department_id::text = split_part(name, '/', 1)
        )
        or exists (
          select 1
          from public.deficiencies d
          where d.id::text = split_part(name, '/', 1)
        )
      )
    )
  )
);

-- Deficiency uploads and mutations must be tied to a Deficiency the caller
-- can edit. Maintenance paths continue to use the source-bound policies below.
drop policy if exists authenticated_can_upload_deficiency_photos on storage.objects;
create policy authenticated_can_upload_deficiency_photos
on storage.objects for insert to authenticated
with check (
  bucket_id = 'deficiency-photos'
  and split_part(name, '/', 2) <> 'maintenance'
  and (
    (
      split_part(name, '/', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
);

drop policy if exists authenticated_can_update_deficiency_photos on storage.objects;
create policy authenticated_can_update_deficiency_photos
on storage.objects for update to authenticated
using (
  bucket_id = 'deficiency-photos'
  and split_part(name, '/', 2) <> 'maintenance'
  and exists (
    select 1
    from public.deficiencies d
    where (
      (d.id::text = split_part(name, '/', 2) and d.department_id::text = split_part(name, '/', 1))
      or d.id::text = split_part(name, '/', 1)
    )
      and public.can_edit_deficiency(d.id)
  )
)
with check (
  bucket_id = 'deficiency-photos'
  and split_part(name, '/', 2) <> 'maintenance'
  and exists (
    select 1
    from public.deficiencies d
    where (
      (d.id::text = split_part(name, '/', 2) and d.department_id::text = split_part(name, '/', 1))
      or d.id::text = split_part(name, '/', 1)
    )
      and public.can_edit_deficiency(d.id)
  )
);

drop policy if exists authenticated_can_delete_deficiency_photos on storage.objects;
create policy authenticated_can_delete_deficiency_photos
on storage.objects for delete to authenticated
using (
  bucket_id = 'deficiency-photos'
  and split_part(name, '/', 2) <> 'maintenance'
  and exists (
    select 1
    from public.deficiencies d
    where d.id::text = split_part(name, '/', 1)
      and public.can_edit_deficiency(d.id)
  )
);

      and exists (
        select 1
        from public.members m
        where m.department_id::text = split_part(name, '/', 1)
          and coalesce(m.active, false) = true
          and auth.uid() is not null
          and (m.auth_user_id = auth.uid() or lower(m.email) = lower(coalesce(auth.email(), '')))
      )
    )
    or exists (
      select 1
      from public.deficiencies d
      where d.id::text = split_part(name, '/', 1)
        and public.can_edit_deficiency(d.id)
    )
  )
);

drop policy if exists authenticated_can_update_deficiency_photos on storage.objects;
create policy authenticated_can_update_deficiency_photos
on storage.objects for update to authenticated
using (
  bucket_id = 'deficiency-photos'
  and split_part(name, '/', 2) <> 'maintenance'
  and exists (
    select 1
    from public.deficiencies d
    where d.id::text = split_part(name, '/', 1)
      and public.can_edit_deficiency(d.id)
  )
)
with check (
  bucket_id = 'deficiency-photos'
  and split_part(name, '/', 2) <> 'maintenance'
  and exists (
    select 1
    from public.deficiencies d
    where d.id::text = split_part(name, '/', 1)
      and public.can_edit_deficiency(d.id)
  )
);

drop policy if exists authenticated_can_delete_deficiency_photos on storage.objects;
create policy authenticated_can_delete_deficiency_photos
on storage.objects for delete to authenticated
using (
  bucket_id = 'deficiency-photos'
  and split_part(name, '/', 2) <> 'maintenance'
  and exists (
    select 1
    from public.deficiencies d
    where d.id::text = split_part(name, '/', 1)
      and public.can_edit_deficiency(d.id)
  )
);
