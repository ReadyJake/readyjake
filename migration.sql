begin;
create table public.rj_call_codes (
 call_id uuid primary key references public.rj_calls(id),
 token uuid not null unique default gen_random_uuid(),
 expires_at timestamptz not null
);
create table public.rj_call_submissions (
 call_id uuid not null references public.rj_calls(id),
 user_id uuid not null references public.profiles(id),
 assignment text not null check(assignment in ('Scene','Station','Standby','Other')),
 minutes integer check(minutes between 0 and 10080),
 submitted_at timestamptz not null default now(),
 status text not null default 'pending' check(status in ('pending','approved','denied')),
 primary key(call_id,user_id)
);
create table public.rj_station_displays (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null references public.departments(id),
 label text not null check(length(trim(label)) between 1 and 100),
 secret uuid not null unique default gen_random_uuid(),
 call_id uuid references public.rj_calls(id),
 revoked boolean not null default false
);
alter table public.rj_call_codes enable row level security;
alter table public.rj_call_submissions enable row level security;
alter table public.rj_station_displays enable row level security;
revoke all on public.rj_call_codes,public.rj_call_submissions,public.rj_station_displays from public,anon,authenticated;
grant select on public.rj_call_submissions,public.rj_station_displays to authenticated;
create policy rj_submission_read on public.rj_call_submissions for select to authenticated using(exists(select 1 from public.rj_calls c where c.id=call_id and (user_id=auth.uid() or public.rj_call_manage(c.department_id))));
create policy rj_display_read on public.rj_station_displays for select to authenticated using(public.is_admin(department_id) and public.rj_module(department_id,'calls'));
create function public.rj_call_open(c uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare d uuid; t uuid;
begin
 select department_id into d from public.rj_calls where id=c and not cancelled for update;
 if d is null or not public.rj_call_manage(d) then raise exception 'Not authorized'; end if;
 insert into public.rj_call_codes(call_id,expires_at) values(c,now()+interval '24 hours') on conflict(call_id) do update set expires_at=excluded.expires_at returning token into t;
 return t;
end $$;
create function public.rj_call_close(c uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.rj_calls where id=c and public.rj_call_manage(department_id)) then raise exception 'Not authorized'; end if;
 delete from public.rj_call_codes where call_id=c;
end $$;
create function public.rj_call_lookup(t uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',c.id,'kind',c.kind,'incident_number',c.incident_number) from public.rj_calls c join public.rj_call_codes q on q.call_id=c.id where q.token=t and q.expires_at>now() and not c.cancelled and public.is_member(c.department_id) and public.rj_module(c.department_id,'calls')
$$;
create function public.rj_call_submit(c uuid,a text,m integer,t uuid default null) returns void language plpgsql security definer set search_path='' as $$
declare d uuid;
begin
 select department_id into d from public.rj_calls where id=c and not cancelled for update;
 if d is null or not public.is_member(d) or not public.rj_module(d,'calls') or (t is not null and not exists(select 1 from public.rj_call_codes where call_id=c and token=t and expires_at>now())) then raise exception 'Incident unavailable'; end if;
 if exists(select 1 from public.rj_call_attendance where call_id=c and user_id=auth.uid()) then raise exception 'Attendance already recorded; contact an officer'; end if;
 insert into public.rj_call_submissions(call_id,user_id,assignment,minutes) values(c,auth.uid(),a,m) on conflict(call_id,user_id) do update set assignment=excluded.assignment,minutes=excluded.minutes,submitted_at=now(),status='pending' where rj_call_submissions.status in ('pending','denied');
 if not found then raise exception 'Already approved'; end if;
end $$;
create function public.rj_call_review(c uuid,u uuid,approve boolean) returns void language plpgsql security definer set search_path='' as $$
declare d uuid; x public.rj_call_submissions%rowtype;
begin
 select department_id into d from public.rj_calls where id=c and not cancelled for update;
 if d is null or not public.rj_call_manage(d) or approve is null or u=auth.uid() then raise exception 'Another authorized officer must review'; end if;
 select * into x from public.rj_call_submissions where call_id=c and user_id=u and status='pending' for update;
 if not found then raise exception 'Submission unavailable'; end if;
 if approve then perform public.rj_record_call(c,u,x.assignment,x.minutes,false); end if;
 update public.rj_call_submissions set status=case when approve then 'approved' else 'denied' end where call_id=c and user_id=u;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'call submission reviewed',jsonb_build_object('call',c,'member',u,'approved',approve));
end $$;
create function public.rj_station_create(d uuid,n text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin(d) or not public.rj_module(d,'calls') then raise exception 'Not authorized'; end if;
 insert into public.rj_station_displays(department_id,label) values(d,trim(n));
end $$;
create function public.rj_station_revoke(s uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.rj_station_displays set revoked=true,call_id=null where id=s and public.is_admin(department_id);
 if not found then raise exception 'Not authorized'; end if;
end $$;
create function public.rj_station_publish(d uuid,c uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.rj_call_manage(d) then raise exception 'Not authorized'; end if;
 if c is not null then
 if not exists(select 1 from public.rj_calls where id=c and department_id=d and not cancelled) then raise exception 'Invalid incident'; end if;
 perform public.rj_call_open(c);
 end if;
 update public.rj_station_displays set call_id=c where department_id=d and not revoked;
end $$;
create function public.rj_station_feed(s uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('label',v.label,'department',d.name,'incident',case when q.token is not null then jsonb_build_object('kind',c.kind,'number',c.incident_number,'token',q.token,'expires_at',q.expires_at) end) from public.rj_station_displays v join public.departments d on d.id=v.department_id left join public.rj_calls c on c.id=v.call_id and not c.cancelled left join public.rj_call_codes q on q.call_id=c.id and q.expires_at>now() where v.secret=s and not v.revoked and d.verified and public.rj_module(d.id,'calls')
$$;
revoke all on function public.rj_call_open(uuid),public.rj_call_close(uuid),public.rj_call_lookup(uuid),public.rj_call_submit(uuid,text,integer,uuid),public.rj_call_review(uuid,uuid,boolean),public.rj_station_create(uuid,text),public.rj_station_revoke(uuid),public.rj_station_publish(uuid,uuid),public.rj_station_feed(uuid) from public,anon,authenticated;
grant execute on function public.rj_call_open(uuid),public.rj_call_close(uuid),public.rj_call_lookup(uuid),public.rj_call_submit(uuid,text,integer,uuid),public.rj_call_review(uuid,uuid,boolean),public.rj_station_create(uuid,text),public.rj_station_revoke(uuid),public.rj_station_publish(uuid,uuid) to authenticated;
grant execute on function public.rj_station_feed(uuid) to anon,authenticated;
commit;
