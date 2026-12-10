-- READ ONLY: run as project owner, inspect results before inviting users.
-- Empty first result is expected for application tables; exceptions require review.
select n.nspname,c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') and not c.relrowsecurity order by c.relname;
-- Review anonymous access to app tables (station RPC is intended, raw tables are not).
select table_name,privilege_type from information_schema.role_table_grants where table_schema='public' and grantee='anon' order by table_name,privilege_type;
-- Inspect security-definer RPC exposure, including implicit PUBLIC execute.
select p.proname,pg_get_function_identity_arguments(p.oid) as args,p.proconfig,has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef order by p.proname;
select m.department_id,m.user_id,m.rank_id from public.memberships m join public.ranks r on r.id=m.rank_id where r.department_id<>m.department_id;
select id,public,file_size_limit,allowed_mime_types from storage.buckets where id in ('rj-minutes','rj-documents','rj-evidence');
