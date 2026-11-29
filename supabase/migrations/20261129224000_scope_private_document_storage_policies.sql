-- These private buckets contain department documents and training evidence.
-- The prior policies were granted to PUBLIC and relied only on auth.email().
-- Restrict them to authenticated, active department members.

drop policy if exists department_documents_select on storage.objects;
create policy department_documents_select
on storage.objects for select to authenticated
using (
  bucket_id = 'department-documents'
  and auth.uid() is not null
  and exists (
    select 1
    from public.members m
    where m.department_id::text = split_part(name, '/', 1)
      and coalesce(m.active, false) = true
      and (
        m.auth_user_id = auth.uid()
        or lower(m.email) = lower(coalesce(auth.email(), ''))
      )
  )
);

drop policy if exists training_evidence_select on storage.objects;
create policy training_evidence_select
on storage.objects for select to authenticated
using (
  bucket_id = 'training-evidence'
  and auth.uid() is not null
  and (
    exists (
      select 1
      from public.members m
      where m.department_id::text = split_part(name, '/', 1)
        and coalesce(m.active, false) = true
        and lower(coalesce(m.role, '')) in ('administrator', 'officer')
        and (
          m.auth_user_id = auth.uid()
          or lower(m.email) = lower(coalesce(auth.email(), ''))
        )
    )
    or exists (
      select 1
      from public.members m
      where m.department_id::text = split_part(name, '/', 1)
        and m.id::text = split_part(name, '/', 2)
        and coalesce(m.active, false) = true
        and (
          m.auth_user_id = auth.uid()
          or lower(m.email) = lower(coalesce(auth.email(), ''))
        )
    )
  )
);

drop policy if exists training_evidence_insert on storage.objects;
create policy training_evidence_insert
on storage.objects for insert to authenticated
with check (
  bucket_id = 'training-evidence'
  and auth.uid() is not null
  and (
    exists (
      select 1
      from public.members m
      where m.department_id::text = split_part(name, '/', 1)
        and coalesce(m.active, false) = true
        and lower(coalesce(m.role, '')) in ('administrator', 'officer')
        and (
          m.auth_user_id = auth.uid()
          or lower(m.email) = lower(coalesce(auth.email(), ''))
        )
    )
    or exists (
      select 1
      from public.members m
      where m.department_id::text = split_part(name, '/', 1)
        and m.id::text = split_part(name, '/', 2)
        and coalesce(m.active, false) = true
        and (
          m.auth_user_id = auth.uid()
          or lower(m.email) = lower(coalesce(auth.email(), ''))
        )
    )
  )
);

drop policy if exists training_evidence_update on storage.objects;
create policy training_evidence_update
on storage.objects for update to authenticated
using (
  bucket_id = 'training-evidence'
  and auth.uid() is not null
  and (
    exists (
      select 1
      from public.members m
      where m.department_id::text = split_part(name, '/', 1)
        and coalesce(m.active, false) = true
        and lower(coalesce(m.role, '')) in ('administrator', 'officer')
        and (
          m.auth_user_id = auth.uid()
          or lower(m.email) = lower(coalesce(auth.email(), ''))
        )
    )
    or exists (
      select 1
      from public.members m
      where m.department_id::text = split_part(name, '/', 1)
        and m.id::text = split_part(name, '/', 2)
        and coalesce(m.active, false) = true
        and (
          m.auth_user_id = auth.uid()
          or lower(m.email) = lower(coalesce(auth.email(), ''))
        )
    )
  )
)
with check (
  bucket_id = 'training-evidence'
  and auth.uid() is not null
  and (
    exists (
      select 1
      from public.members m
      where m.department_id::text = split_part(name, '/', 1)
        and coalesce(m.active, false) = true
        and lower(coalesce(m.role, '')) in ('administrator', 'officer')
        and (
          m.auth_user_id = auth.uid()
          or lower(m.email) = lower(coalesce(auth.email(), ''))
        )
    )
    or exists (
      select 1
      from public.members m
      where m.department_id::text = split_part(name, '/', 1)
        and m.id::text = split_part(name, '/', 2)
        and coalesce(m.active, false) = true
        and (
          m.auth_user_id = auth.uid()
          or lower(m.email) = lower(coalesce(auth.email(), ''))
        )
    )
  )
);

drop policy if exists training_evidence_delete on storage.objects;
create policy training_evidence_delete
on storage.objects for delete to authenticated
using (
  bucket_id = 'training-evidence'
  and auth.uid() is not null
  and (
    exists (
      select 1
      from public.members m
      where m.department_id::text = split_part(name, '/', 1)
        and coalesce(m.active, false) = true
        and lower(coalesce(m.role, '')) in ('administrator', 'officer')
        and (
          m.auth_user_id = auth.uid()
          or lower(m.email) = lower(coalesce(auth.email(), ''))
        )
    )
    or exists (
      select 1
      from public.members m
      where m.department_id::text = split_part(name, '/', 1)
        and m.id::text = split_part(name, '/', 2)
        and coalesce(m.active, false) = true
        and (
          m.auth_user_id = auth.uid()
          or lower(m.email) = lower(coalesce(auth.email(), ''))
        )
    )
  )
);