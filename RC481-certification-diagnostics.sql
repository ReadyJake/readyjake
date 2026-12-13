-- Read-only: inspect deployed certification RPC signatures and table policies.
select p.proname, pg_get_function_identity_arguments(p.oid) as arguments,
 pg_get_function_result(p.oid) as result_type,
 has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('rj_submit_qualification','rj_review_qualification');
select policyname,cmd,roles,qual,with_check from pg_policies
where schemaname='public' and tablename='rj_qualifications';
