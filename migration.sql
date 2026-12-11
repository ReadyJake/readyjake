begin;
-- RC4.6.2: keep manual attendance and self-submissions consistent.
create or replace function public.rj_record_call(c uuid,u uuid,a text,m integer,remove_entry boolean)
returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or not public.rj_call_manage(x.department_id) or x.cancelled or remove_entry is null then raise exception 'Call unavailable'; end if;
 if u is null or u=auth.uid() then raise exception 'Another authorized officer must record or correct your attendance'; end if;
 if remove_entry then
  delete from public.rj_call_attendance where call_id=c and user_id=u;
  update public.rj_call_submissions set status='denied' where call_id=c and user_id=u and status='approved';
 else
  if a is null or a not in ('Scene','Station','Standby','Other') or (m is not null and m not between 0 and 10080) then raise exception 'Invalid assignment or duration'; end if;
  if not exists(select 1 from public.memberships where department_id=x.department_id and user_id=u and status='active') then raise exception 'Member is not active'; end if;
  insert into public.rj_call_attendance(department_id,call_id,user_id,assignment,minutes,recorded_by) values(x.department_id,c,u,a,m,auth.uid())
  on conflict(call_id,user_id) do update set assignment=excluded.assignment,minutes=excluded.minutes,recorded_by=excluded.recorded_by,recorded_at=now();
  update public.rj_call_submissions set status='approved' where call_id=c and user_id=u and status='pending';
 end if;
 insert into public.audit_log(department_id,actor,action,detail) values(x.department_id,auth.uid(),'call attendance changed',jsonb_build_object('call',c,'member',u,'assignment',a,'minutes',m,'removed',remove_entry));
end $$;

-- Atomic bulk recording. No existing verified record is overwritten.
create or replace function public.rj_record_call_bulk(c uuid,people uuid[],a text,m integer)
returns integer language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; person uuid; total integer:=0;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or not public.rj_call_manage(x.department_id) or x.cancelled then raise exception 'Call unavailable'; end if;
 if people is null or cardinality(people) not between 1 and 250 or array_position(people,null) is not null then raise exception 'Select 1 to 250 responders'; end if;
 if auth.uid()=any(people) then raise exception 'Submit your own attendance for independent review'; end if;
 for person in select distinct v from unnest(people) as p(v) order by v loop
  if exists(select 1 from public.rj_call_attendance where call_id=c and user_id=person) then raise exception 'A selected member already has verified attendance; refresh and try again'; end if;
  perform public.rj_record_call(c,person,a,m,false);
  total:=total+1;
 end loop;
 return total;
end $$;
revoke all on function public.rj_record_call(uuid,uuid,text,integer,boolean),public.rj_record_call_bulk(uuid,uuid[],text,integer) from public,anon,authenticated;
grant execute on function public.rj_record_call(uuid,uuid,text,integer,boolean),public.rj_record_call_bulk(uuid,uuid[],text,integer) to authenticated;
-- Reconcile pre-existing pending submissions that already have verified attendance.
update public.rj_call_submissions s set status='approved'
where s.status='pending' and exists(select 1 from public.rj_call_attendance a where a.call_id=s.call_id and a.user_id=s.user_id);
commit;
