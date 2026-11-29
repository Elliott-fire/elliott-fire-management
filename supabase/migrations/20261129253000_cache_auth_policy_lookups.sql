-- Supabase recommends wrapping auth helper calls in scalar SELECTs so
-- PostgreSQL can evaluate them once per statement rather than once per row.
-- This is a semantics-preserving policy optimization.
do $migration$
declare
  r record;
  v_using text;
  v_check text;
  v_sql text;
begin
  for r in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname in ('public', 'storage')
      and (
        position('auth.uid()' in coalesce(qual, '') || coalesce(with_check, '')) > 0
        or position('auth.email()' in coalesce(qual, '') || coalesce(with_check, '')) > 0
        or position('auth.role()' in coalesce(qual, '') || coalesce(with_check, '')) > 0
      )
  loop
    v_using := r.qual;
    v_check := r.with_check;

    if v_using is not null then
      v_using := replace(v_using, 'auth.uid()', '(select auth.uid())');
      v_using := replace(v_using, 'auth.email()', '(select auth.email())');
      v_using := replace(v_using, 'auth.role()', '(select auth.role())');
    end if;

    if v_check is not null then
      v_check := replace(v_check, 'auth.uid()', '(select auth.uid())');
      v_check := replace(v_check, 'auth.email()', '(select auth.email())');
      v_check := replace(v_check, 'auth.role()', '(select auth.role())');
    end if;

    v_sql := format('alter policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
    if v_using is not null then
      v_sql := v_sql || format(' using (%s)', v_using);
    end if;
    if v_check is not null then
      v_sql := v_sql || format(' with check (%s)', v_check);
    end if;

    execute v_sql;
  end loop;
end;
$migration$;
