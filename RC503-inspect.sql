select p.proname as function_name, pg_get_functiondef(p.oid) as definition
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('rj_review_manual','rj_verify_training','rj_enter_manual','rj_review_qualification')
order by p.proname;
