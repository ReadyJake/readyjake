begin;
alter table public.modules drop constraint modules_module_check;
alter table public.modules add constraint modules_module_check check(module in ('personnel','training_calendar','training_records','district_calendar','inventory','expiration_tracking','apparatus','inspections','preplans','documents','communications','maintenance','reports','attendance'));
create table public.rj_sessions(
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null references public.departments(id),
 kind text not null check(kind in ('meeting','work')),
 title text not null check(length(trim(title)) between 1 and 150),
 starts_at timestamptz not null,
 minutes integer not null check(minutes between 1 and 1440),
 description text not null default '' check(length(description)<=4000),
 created_by uuid not null references public.profiles(id)
);
create table public.rj_session_attendance(
 session_id uuid references public.rj_sessions(id),
 user_id uuid references public.profiles(id),
 source text not null check(source in ('qr','officer')),
 entered_by uuid not null references public.profiles(id),
 entered_at timestamptz not null default now(),
 primary key(session_id,user_id)
);
create table public.rj_session_codes(
 session_id uuid primary key references public.rj_sessions(id),
 token uuid unique not null,
 expires_at timestamptz not null
);
alter table public.rj_sessions enable row level security;
alter table public.rj_session_attendance enable row level security;
alter table public.rj_session_codes enable row level security;
revoke all on public.rj_sessions,public.rj_session_attendance,public.rj_session_codes from public,anon,authenticated;
grant select on public.rj_sessions,public.rj_session_attendance to authenticated;
create policy rj_sessions_read on public.rj_sessions for select to authenticated using(public.is_member(department_id) and public.rj_module(department_id,'attendance'));
create policy rj_attendance_read on public.rj_session_attendance for select to authenticated using(exists(select 1 from public.rj_sessions s where s.id=session_id and (user_id=auth.uid() or public.is_admin(s.department_id))));
create function public.rj_create_session(d uuid,k text,t text,dt timestamptz,m integer,n text) returns uuid language plpgsql security definer set search_path='' as $$
declare e uuid;
begin
 if not public.is_admin(d) or not public.rj_module(d,'attendance') then raise exception 'Not authorized'; end if;
 insert into public.rj_sessions(department_id,kind,title,starts_at,minutes,description,created_by) values(d,k,trim(t),dt,m,coalesce(n,''),auth.uid()) returning id into e;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'attendance session created',jsonb_build_object('session',e));
 return e;
end $$;
create function public.rj_open_checkin(e uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare d uuid; tok uuid:=gen_random_uuid();
begin
 select department_id into d from public.rj_sessions where id=e and starts_at<=now()+interval '30 minutes' and starts_at+minutes*interval '1 minute'>now()-interval '30 minutes';
 if d is null or not public.is_admin(d) or not public.rj_module(d,'attendance') then raise exception 'Check-in is available only near the session time'; end if;
 insert into public.rj_session_codes values(e,tok,now()+interval '15 minutes') on conflict(session_id) do update set token=excluded.token,expires_at=excluded.expires_at;
 return tok;
end $$;
create function public.rj_checkin(tok uuid) returns text language plpgsql security definer set search_path='' as $$
declare s public.rj_sessions%rowtype;
begin
 select a.* into s from public.rj_sessions a join public.rj_session_codes c on c.session_id=a.id where c.token=tok and c.expires_at>now();
 if not found or not public.is_member(s.department_id) or not public.rj_module(s.department_id,'attendance') then raise exception 'Invalid or expired check-in, or membership not authorized'; end if;
 insert into public.rj_session_attendance values(s.id,auth.uid(),'qr',auth.uid(),now()) on conflict do nothing;
 return s.title;
end $$;
create function public.rj_back_attendance(e uuid,people uuid[]) returns void language plpgsql security definer set search_path='' as $$
declare d uuid; u uuid;
begin
 select department_id into d from public.rj_sessions where id=e and starts_at<=now();
 if d is null or not public.is_admin(d) or not public.rj_module(d,'attendance') or coalesce(cardinality(people),0) not between 1 and 250 then raise exception 'Not authorized or invalid attendees'; end if;
 foreach u in array people loop
 if not exists(select 1 from public.memberships where department_id=d and user_id=u and status='active') then raise exception 'Attendee must be an active member'; end if;
 insert into public.rj_session_attendance values(e,u,'officer',auth.uid(),now()) on conflict do nothing;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'attendance entered',jsonb_build_object('session',e,'member',u));
 end loop;
end $$;
revoke all on function public.rj_create_session(uuid,text,text,timestamptz,integer,text),public.rj_open_checkin(uuid),public.rj_checkin(uuid),public.rj_back_attendance(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.rj_create_session(uuid,text,text,timestamptz,integer,text),public.rj_open_checkin(uuid),public.rj_checkin(uuid),public.rj_back_attendance(uuid,uuid[]) to authenticated;
insert into public.modules(department_id,module,enabled) select id,'attendance',true from public.departments where verified and name='Worcester Fire & Rescue' and state='VT' on conflict do nothing;
commit;
