-- Run at the end of beta to disable the one-account exception.
-- Keep normal officer reviews and historical audit records intact.
begin;
create or replace function public.rj514a_self_cert_review(d uuid)
returns boolean
language sql stable security definer
set search_path=''
as $$ select false $$;
revoke all on function public.rj514a_self_cert_review(uuid) from public,anon,authenticated;
grant execute on function public.rj514a_self_cert_review(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
