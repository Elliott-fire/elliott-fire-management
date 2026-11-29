-- Anonymous clients should never write directly to application tables.
-- Public registration and other guest entry points use explicitly authorized
-- SECURITY DEFINER RPCs; keep SELECT grants intact for public reference lookups.
revoke insert, update, delete, truncate, references, trigger
on all tables in schema public
from anon;
