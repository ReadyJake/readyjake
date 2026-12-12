begin;
-- Restricted recovery archive: no direct member access.
create table if not exists public.rj_deleted_incidents (
 id bigint generated always as identity primary key,
 call_id uuid not null,
 department_id uuid not null,
 deleted_by uuid not null,
 deleted_at timestamptz not null default now(),
 snapshot jsonb not null
);
alter table public.rj_deleted_incidents enable row level security;
revoke all on public.rj_deleted_incidents from public,anon,authenticated;

-- Keep existing RPC signature for compatibility with RC4.7.1.
create or replace function public.rj_delete_empty_incident(c uuid)
returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true or not exists(select 1 from public.memberships m where m.department_id=x.department_id and m.user_id=auth.uid() and m.status='active' and m.role='admin') then
 raise exception 'Incident unavailable or department administrator required'; end if;
 insert into public.rj_deleted_incidents(call_id,department_id,deleted_by,snapshot)
 values(c,x.department_id,auth.uid(),jsonb_build_object('incident',to_jsonb(x),
 'attendance',(select coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) from public.rj_call_attendance a where a.call_id=c),
 'submissions',(select coalesce(jsonb_agg(to_jsonb(s)),'[]'::jsonb) from public.rj_call_submissions s where s.call_id=c),
 'narratives',(select coalesce(jsonb_agg(to_jsonb(n)),'[]'::jsonb) from public.rj_incident_narratives n where n.call_id=c),
 'dispatch',(select coalesce(jsonb_agg(to_jsonb(i)),'[]'::jsonb) from public.rj_dispatch_imports i where i.call_id=c)));
 delete from public.rj_call_submissions where call_id=c;
 delete from public.rj_call_attendance where call_id=c;
 delete from public.rj_incident_narratives where call_id=c;
 delete from public.rj_dispatch_imports where call_id=c;
 delete from public.rj_calls where id=c;
 insert into public.audit_log(department_id,actor,action,detail) values(x.department_id,auth.uid(),'duplicate incident deleted',jsonb_build_object('call',c,'incident_number',x.incident_number,'kind',x.kind));
end $$;

-- Approve the signed-in officer's own pending submission, preserving submitted values.
create or replace function public.rj_approve_own_call(c uuid)
returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; s public.rj_call_submissions%rowtype;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true or x.cancelled then raise exception 'Incident unavailable or officer permission required'; end if;
 if not exists(select 1 from public.memberships m where m.department_id=x.department_id and m.user_id=auth.uid() and m.status='active') then raise exception 'Active membership required'; end if;
 select * into s from public.rj_call_submissions where call_id=c and user_id=auth.uid() and status='pending' for update;
 if not found then raise exception 'No pending submission to approve'; end if;
 if s.assignment is null or s.assignment not in ('Scene','Station','Standby','Other') or (s.minutes is not null and s.minutes not between 0 and 10080) then raise exception 'Invalid attendance'; end if;
 insert into public.rj_call_attendance(department_id,call_id,user_id,assignment,minutes,recorded_by)
 values(x.department_id,c,auth.uid(),s.assignment,s.minutes,auth.uid())
 on conflict(call_id,user_id) do nothing;
 update public.rj_call_submissions set status='approved' where call_id=c and user_id=auth.uid() and status='pending';
 insert into public.audit_log(department_id,actor,action,detail) values(x.department_id,auth.uid(),'self attendance approved',jsonb_build_object('call',c,'member',auth.uid(),'assignment',s.assignment,'minutes',s.minutes));
end $$;
revoke all on function public.rj_delete_empty_incident(uuid), public.rj_approve_own_call(uuid) from public,anon,authenticated;
grant execute on function public.rj_delete_empty_incident(uuid), public.rj_approve_own_call(uuid) to authenticated;
commit;
