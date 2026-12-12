begin;
-- Only department admins can remove empty duplicate incidents. Existing evidence is protected.
create or replace function public.rj_delete_empty_incident(c uuid)
returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype;
begin
 if auth.uid() is null then raise exception 'Sign-in required'; end if;
 select * into x from public.rj_calls where id=c for update;
 if not found or public.rj_call_manage(x.department_id) is distinct from true or not exists(select 1 from public.memberships m where m.department_id=x.department_id and m.user_id=auth.uid() and m.status='active' and m.role='admin') then raise exception 'Incident unavailable or department administrator required'; end if;
 if exists(select 1 from public.rj_call_attendance where call_id=c) or exists(select 1 from public.rj_call_submissions where call_id=c) or exists(select 1 from public.rj_incident_narratives where call_id=c) or exists(select 1 from public.rj_dispatch_imports where call_id=c) then raise exception 'Incident contains attendance, submissions, narratives or a dispatch report. Reconcile these records before deleting.'; end if;
 insert into public.audit_log(department_id,actor,action,detail) values(x.department_id,auth.uid(),'empty duplicate incident deleted',jsonb_build_object('call',c,'incident_number',x.incident_number,'kind',x.kind,'started_at',x.started_at,'ended_at',x.ended_at));
 delete from public.rj_calls where id=c;
end $$;
revoke all on function public.rj_delete_empty_incident(uuid) from public,anon,authenticated;
grant execute on function public.rj_delete_empty_incident(uuid) to authenticated;
commit;
