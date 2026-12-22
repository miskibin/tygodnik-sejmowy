-- The public API key only ever reads. Supabase's defaults had also given it
-- write privileges on every table and execute on the loader functions.
-- Revert with the matching GRANT statements if a public form ever needs them.
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke usage, update on all sequences in schema public from anon, authenticated;
alter default privileges for role postgres in schema public revoke insert, update, delete, truncate, references, trigger on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke usage, update on sequences from anon, authenticated;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
      and p.proowner = 'postgres'::regrole
      and p.proname ~ '^(load|refresh|backfill|cleanup)_'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
