-- Prevent unbounded uploads to private operational document buckets.
-- Preserve accepted file types and all existing stored objects.
update storage.buckets
set file_size_limit = 52428800
where id in ('deficiency-photos', 'department-documents');

update storage.buckets
set file_size_limit = 15728640
where id = 'training-evidence';
