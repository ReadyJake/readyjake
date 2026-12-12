begin;
-- Full active department roster and attendance, restricted to attendance managers.
create or replace function public.rj_incident_attendance_workspace(c uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare x public.rj_calls%rowtype;
begin
 select * into x from public.rj_calls where id=c;
 if not found or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true then raise exception 'Incident unavailable or officer permission required'; end if;
 return jsonb_build_object(
 'roster',(select coalesce(jsonb_agg(jsonb_build_object('user_id',m.user_id,'display_name',coalesce(nullif(p.display_name,''),m.user_id::text)) order by p.display_name),'[]'::jsonb) from public.memberships m left join public.profiles p on p.id=m.user_id where m.department_id=x.department_id and m.status='active'),
 'attendance',(select coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) from public.rj_call_attendance a where a.call_id=c),
 'submissions',(select coalesce(jsonb_agg(to_jsonb(s)),'[]'::jsonb) from public.rj_call_submissions s where s.call_id=c));
end $$;

create or replace function public.rj_record_call(c uuid,u uuid,a text,m integer,remove_entry boolean)
returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true or x.cancelled or remove_entry is null then raise exception 'Call unavailable or officer permission required'; end if;
 if u is null then raise exception 'Member required'; end if;
 if remove_entry then
  if u=auth.uid() then raise exception 'Another authorized officer must remove your attendance'; end if;
  delete from public.rj_call_attendance where call_id=c and user_id=u;
  update public.rj_call_submissions set status='denied' where call_id=c and user_id=u and status='approved';
 else
  if a is null or a not in ('Scene','Station','Standby','Other') or (m is not null and m not between 0 and 10080) then raise exception 'Invalid assignment or duration'; end if;
  if not exists(select 1 from public.memberships v where v.department_id=x.department_id and v.user_id=u and v.status='active') then raise exception 'Selected member is not active in this department'; end if;
  insert into public.rj_call_attendance(department_id,call_id,user_id,assignment,minutes,recorded_by) values(x.department_id,c,u,a,m,auth.uid())
  on conflict(call_id,user_id) do update set assignment=excluded.assignment,minutes=excluded.minutes,recorded_by=excluded.recorded_by,recorded_at=now();
  update public.rj_call_submissions set status='approved' where call_id=c and user_id=u and status='pending';
 end if;
 insert into public.audit_log(department_id,actor,action,detail) values(x.department_id,auth.uid(),'call attendance changed',jsonb_build_object('call',c,'member',u,'assignment',a,'minutes',m,'removed',remove_entry,'self_recorded',u=auth.uid()));
end $$;

create or replace function public.rj_record_call_bulk(c uuid,people uuid[],a text,m integer)
returns integer language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; person uuid; total integer:=0;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true or x.cancelled then raise exception 'Call unavailable or officer permission required'; end if;
 if people is null or cardinality(people) not between 1 and 250 or array_position(people,null) is not null then raise exception 'Select 1 to 250 responders'; end if;
 for person in select distinct v from unnest(people) as p(v) order by v loop
  if exists(select 1 from public.rj_call_attendance where call_id=c and user_id=person) then raise exception 'A selected member already has verified attendance; refresh and try again'; end if;
  perform public.rj_record_call(c,person,a,m,false);
  total:=total+1;
 end loop;
 return total;
end $$;

create or replace function public.rj_approve_own_call(c uuid)
returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; s public.rj_call_submissions%rowtype;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true or x.cancelled then raise exception 'Incident unavailable or officer permission required'; end if;
 select * into s from public.rj_call_submissions where call_id=c and user_id=auth.uid() and status='pending' for update;
 if not found then raise exception 'No pending submission to approve'; end if;
 perform public.rj_record_call(c,auth.uid(),s.assignment,s.minutes,false);
end $$;
revoke all on function public.rj_incident_attendance_workspace(uuid),public.rj_record_call(uuid,uuid,text,integer,boolean),public.rj_record_call_bulk(uuid,uuid[],text,integer),public.rj_approve_own_call(uuid) from public,anon,authenticated;
grant execute on function public.rj_incident_attendance_workspace(uuid),public.rj_record_call(uuid,uuid,text,integer,boolean),public.rj_record_call_bulk(uuid,uuid[],text,integer),public.rj_approve_own_call(uuid) to authenticated;
commit;
