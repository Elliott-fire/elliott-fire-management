-- Make Deficiency and Maintenance files private. Public bucket reads bypass
-- storage.objects SELECT policies, so all reads must use signed URLs and the
-- caller's normal department-scoped record permissions.
update storage.buckets
set public = false
where id = 'deficiency-photos';

-- Maintenance paths use: department_id/maintenance/record_id/...
-- New Deficiency paths use: department_id/deficiency_id/filename
-- Legacy Deficiency paths use: deficiency_id/filename
-- Existing object names are retained; both Deficiency path formats are read.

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
        or (
          split_part(name, '/', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
      )
    )
  )
);

-- New photo uploads happen immediately before the Deficiency row is inserted.
-- Therefore, new paths include the department ID and a UUID Deficiency ID;
-- the insert policy checks that the authenticated uploader is an active
-- member of that department. Legacy-path inserts are allowed only for a row
-- the caller can edit. Update/delete always require an existing editable row.

drop policy if exists authenticated_can_upload_deficiency_photos on storage.objects;
create policy authenticated_can_upload_deficiency_photos
on storage.objects for insert to authenticated
with check (
  bucket_id = 'deficiency-photos'
  and split_part(name, '/', 2) <> 'maintenance'
  and (
    (
      split_part(name, '/', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and exists (
        select 1
        from public.members m
        where m.department_id::text = split_part(name, '/', 1)
          and coalesce(m.active, false) = true
          and auth.uid() is not null
          and (
            m.auth_user_id = auth.uid()
            or lower(m.email) = lower(coalesce(auth.email(), ''))
          )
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
    where (
      (d.id::text = split_part(name, '/', 2) and d.department_id::text = split_part(name, '/', 1))
      or d.id::text = split_part(name, '/', 1)
    )
      and public.can_edit_deficiency(d.id)
  )
);

          and owner_id = auth.uid()::text
          and exists (
            select 1
            from public.members m
            where m.department_id::text = split_part(name, '/', 1)
              and coalesce(m.active, false) = true
              and auth.uid() is not null
              and (
                m.auth_user_id = auth.uid()
                or lower(m.email) = lower(coalesce(auth.email(), ''))
              )
          )
        )
      )
    )
  )
);

-- New photo uploads happen immediately before the Deficiency row is inserted.
-- Therefore, new paths include the department ID and a UUID Deficiency ID;
-- the insert policy checks that the authenticated uploader is an active
-- member of that department. Legacy-path inserts are allowed only for a row
-- the caller can edit. Update/delete always require an existing editable row.

drop policy if exists authenticated_can_upload_deficiency_photos on storage.objects;
create policy authenticated_can_upload_deficiency_photos
on storage.objects for insert to authenticated
with check (
  bucket_id = 'deficiency-photos'
  and split_part(name, '/', 2) <> 'maintenance'
  and (
    (
      split_part(name, '/', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and exists (
        select 1
        from public.members m
        where m.department_id::text = split_part(name, '/', 1)
          and coalesce(m.active, false) = true
          and auth.uid() is not null
          and (
            m.auth_user_id = auth.uid()
            or lower(m.email) = lower(coalesce(auth.email(), ''))
          )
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
    where (
      (d.id::text = split_part(name, '/', 2) and d.department_id::text = split_part(name, '/', 1))
      or d.id::text = split_part(name, '/', 1)
    )
      and public.can_edit_deficiency(d.id)
  )
);
