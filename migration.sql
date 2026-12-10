begin;
alter table public.modules drop constraint if exists modules_module_check;
alter table public.modules add constraint modules_module_check check(module in ('personnel','training_calendar','training_records','district_calendar','inventory','expiration_tracking','apparatus','inspections','preplans','documents','communications','maintenance','reports','attendance','calls'));
create table public.rj_calls (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null references public.departments(id),
 incident_number text not null check(length(trim(incident_number)) between 1 and 80),
 kind text not null check(length(trim(kind)) between 1 and 100),
 started_at timestamptz not null,
 ended_at timestamptz check(ended_at>=started_at),
 cancelled boolean not null default false,
 created_by uuid not null references public.profiles(id),
 unique(department_id,id)
);
create unique index rj_call_number_unique on public.rj_calls(department_id,lower(trim(incident_number)));
create table public.rj_call_attendance (
 department_id uuid not null,
 call_id uuid not null,
 user_id uuid not null,
 assignment text not null check(assignment in ('Scene','Station','Standby','Other')),
 minutes integer check(minutes between 0 and 10080),
 recorded_by uuid not null references public.profiles(id),
 recorded_at timestamptz not null default now(),
 primary key(call_id,user_id),
 foreign key(department_id,call_id) references public.rj_calls(department_id,id),
 foreign key(department_id,user_id) references public.memberships(department_id,user_id)
);
create function public.rj_call_manage(d uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.rj_can(d,'attendance') and public.rj_module(d,'calls')
$$;
alter table public.rj_calls enable row level security;
alter table public.rj_call_attendance enable row level security;
revoke all on public.rj_calls,public.rj_call_attendance from public,anon,authenticated;
grant select on public.rj_calls,public.rj_call_attendance to authenticated;
grant insert(department_id,incident_number,kind,started_at,ended_at,created_by),update(incident_number,kind,started_at,ended_at,cancelled) on public.rj_calls to authenticated;
create policy rj_calls_read on public.rj_calls for select to authenticated using(public.is_member(department_id) and public.rj_module(department_id,'calls'));
create policy rj_calls_insert on public.rj_calls for insert to authenticated with check(public.rj_call_manage(department_id) and created_by=auth.uid() and started_at<=now());
create policy rj_calls_update on public.rj_calls for update to authenticated using(public.rj_call_manage(department_id)) with check(public.rj_call_manage(department_id) and started_at<=now());
create policy rj_call_attendance_read on public.rj_call_attendance for select to authenticated using(public.is_member(department_id) and public.rj_module(department_id,'calls') and (user_id=auth.uid() or public.rj_call_manage(department_id)));
create trigger rj_calls_audit after insert or update on public.rj_calls for each row execute function public.log_change();
create function public.rj_call_roster(d uuid) returns table(user_id uuid,display_name text) language sql stable security definer set search_path='' as $$
 select m.user_id,p.display_name from public.memberships m join public.profiles p on p.id=m.user_id where m.department_id=d and m.status='active' and public.rj_call_manage(d) order by p.display_name
$$;
create function public.rj_record_call(c uuid,u uuid,a text,m integer,remove_entry boolean) returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or not public.rj_call_manage(x.department_id) or x.cancelled or remove_entry is null then raise exception 'Call unavailable'; end if;
 if remove_entry then
  delete from public.rj_call_attendance where call_id=c and user_id=u;
 else
  if not exists(select 1 from public.memberships where department_id=x.department_id and user_id=u and status='active') then raise exception 'Member is not active'; end if;
  insert into public.rj_call_attendance(department_id,call_id,user_id,assignment,minutes,recorded_by) values(x.department_id,c,u,a,m,auth.uid()) on conflict(call_id,user_id) do update set assignment=excluded.assignment,minutes=excluded.minutes,recorded_by=excluded.recorded_by,recorded_at=now();
 end if;
 insert into public.audit_log(department_id,actor,action,detail) values(x.department_id,auth.uid(),'call attendance changed',jsonb_build_object('call',c,'member',u,'assignment',a,'minutes',m,'removed',remove_entry));
end $$;
revoke all on function public.rj_call_manage(uuid),public.rj_call_roster(uuid),public.rj_record_call(uuid,uuid,text,integer,boolean) from public,anon,authenticated;
grant execute on function public.rj_call_manage(uuid),public.rj_call_roster(uuid),public.rj_record_call(uuid,uuid,text,integer,boolean) to authenticated;
commit;
