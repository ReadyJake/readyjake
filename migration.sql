begin;
create table public.rj_calendar_events (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null references public.departments(id),
 created_by uuid not null references public.profiles(id),
 category text not null check(length(trim(category)) between 1 and 80),
 title text not null check(length(trim(title)) between 1 and 150),
 starts_at timestamptz not null,
 minutes integer not null check(minutes between 1 and 1440),
 location text not null default '', description text not null default '' check(length(description)<=4000),
 audience text not null check(audience in ('all','selected','assignments','personal','admins')),
 invitees uuid[] not null default '{}', assignments text[] not null default '{}',
 rsvp_enabled boolean not null default true, attendance_enabled boolean not null default false,
 qr_enabled boolean not null default false, max_participants integer check(max_participants between 1 and 10000),
 cancelled boolean not null default false,
 check(not qr_enabled or attendance_enabled),
 check(audience <> 'selected' or cardinality(invitees)>0),
 check(audience <> 'assignments' or cardinality(assignments)>0)
);
create table public.rj_calendar_rsvp(event_id uuid references public.rj_calendar_events(id), user_id uuid references public.profiles(id), response text not null check(response in ('yes','no','maybe')), primary key(event_id,user_id));
create table public.rj_calendar_attendance(event_id uuid references public.rj_calendar_events(id),user_id uuid references public.profiles(id),source text not null check(source in ('qr','officer')),entered_by uuid not null references public.profiles(id),entered_at timestamptz not null default now(),primary key(event_id,user_id));
create table public.rj_calendar_codes(event_id uuid primary key references public.rj_calendar_events(id),token uuid unique not null,expires_at timestamptz not null);
create function public.rj_calendar_audience(e uuid,u uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rj_calendar_events c join public.memberships m on m.department_id=c.department_id and m.user_id=u and m.status='active' join public.departments d on d.id=c.department_id and d.verified where c.id=e and (c.created_by=u or c.audience='all' or (c.audience='admins' and m.role='admin') or (c.audience='selected' and u=any(c.invitees)) or (c.audience='assignments' and exists(select 1 from public.rj_member_assignments a where a.department_id=c.department_id and a.user_id=u and a.assignment=any(c.assignments)))));
$$;
create function public.rj_calendar_access(e uuid,manage boolean) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rj_calendar_events c where c.id=e and public.rj_module(c.department_id,'training_calendar') and public.rj_calendar_audience(e,auth.uid()) and (not manage or public.is_admin(c.department_id)));
$$;
alter table public.rj_calendar_events enable row level security;
alter table public.rj_calendar_rsvp enable row level security;
alter table public.rj_calendar_attendance enable row level security;
alter table public.rj_calendar_codes enable row level security;
revoke all on public.rj_calendar_events,public.rj_calendar_rsvp,public.rj_calendar_attendance,public.rj_calendar_codes from public,anon,authenticated;
-- Do not expose audience member identifiers to ordinary participants.
grant select(id,department_id,category,title,starts_at,minutes,location,description,audience,rsvp_enabled,attendance_enabled,qr_enabled,max_participants,cancelled) on public.rj_calendar_events to authenticated;
grant select on public.rj_calendar_rsvp,public.rj_calendar_attendance to authenticated;
create policy rj_calendar_read on public.rj_calendar_events for select to authenticated using(public.rj_calendar_access(id,false));
create policy rj_calendar_rsvp_read on public.rj_calendar_rsvp for select to authenticated using(public.rj_calendar_access(event_id,false) and (user_id=auth.uid() or public.rj_calendar_access(event_id,true)));
create policy rj_calendar_attendance_read on public.rj_calendar_attendance for select to authenticated using(public.rj_calendar_access(event_id,false) and (user_id=auth.uid() or public.rj_calendar_access(event_id,true)));
create function public.rj_calendar_create(d uuid,k text,t text,dt timestamptz,m integer,l text,n text,a text,people uuid[],groups text[],r boolean,b boolean,q boolean,cap integer) returns uuid language plpgsql security definer set search_path='' as $$
declare e uuid;
begin
 if not public.is_admin(d) or not public.rj_module(d,'training_calendar') then raise exception 'Not authorized'; end if;
 if exists(select 1 from unnest(coalesce(people,'{}'::uuid[])) p where not exists(select 1 from public.memberships x where x.department_id=d and x.user_id=p and x.status='active')) then raise exception 'Invalid invited member'; end if;
 insert into public.rj_calendar_events(department_id,created_by,category,title,starts_at,minutes,location,description,audience,invitees,assignments,rsvp_enabled,attendance_enabled,qr_enabled,max_participants) values(d,auth.uid(),trim(k),trim(t),dt,m,coalesce(l,''),coalesce(n,''),a,coalesce(people,'{}'),coalesce(groups,'{}'),r,b,q,cap) returning id into e;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'calendar event created',jsonb_build_object('event',e)); return e;
end $$;
create function public.rj_calendar_reply(e uuid,r text) returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_calendar_events%rowtype;
begin
 select * into x from public.rj_calendar_events where id=e for update;
 if not found or not public.rj_calendar_access(e,false) or x.cancelled or not x.rsvp_enabled or x.starts_at<=now() or r is null or r not in ('yes','maybe','no') then raise exception 'RSVP unavailable'; end if;
 if r='yes' and x.max_participants is not null and (select count(*) from public.rj_calendar_rsvp where event_id=e and response='yes' and user_id<>auth.uid())>=x.max_participants then raise exception 'Event full'; end if;
 insert into public.rj_calendar_rsvp values(e,auth.uid(),r) on conflict(event_id,user_id) do update set response=excluded.response;
end $$;
create function public.rj_calendar_count(e uuid) returns bigint language sql stable security definer set search_path='' as $$ select count(*) from public.rj_calendar_rsvp where event_id=e and response='yes' and public.rj_calendar_access(e,false) $$;
create function public.rj_calendar_cancel(e uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.rj_calendar_access(e,true) then raise exception 'Not authorized'; end if;
 update public.rj_calendar_events set cancelled=true where id=e;
 delete from public.rj_calendar_codes where event_id=e;
 insert into public.audit_log(department_id,actor,action,detail) select department_id,auth.uid(),'calendar event cancelled',jsonb_build_object('event',e) from public.rj_calendar_events where id=e;
end $$;
create function public.rj_calendar_open(e uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare tok uuid:=gen_random_uuid();
begin
 if not public.rj_calendar_access(e,true) or not exists(select 1 from public.rj_calendar_events where id=e and not cancelled and attendance_enabled and qr_enabled and starts_at<=now()+interval '30 minutes' and starts_at+minutes*interval '1 minute'>now()-interval '30 minutes') then raise exception 'Check-in unavailable'; end if;
 insert into public.rj_calendar_codes values(e,tok,now()+interval '15 minutes') on conflict(event_id) do update set token=excluded.token,expires_at=excluded.expires_at; return tok;
end $$;
create function public.rj_calendar_checkin(tok uuid) returns text language plpgsql security definer set search_path='' as $$
declare x public.rj_calendar_events%rowtype;
begin
 select c.* into x from public.rj_calendar_events c join public.rj_calendar_codes k on k.event_id=c.id where k.token=tok and k.expires_at>now() and not c.cancelled and c.attendance_enabled and c.qr_enabled;
 if not found or not public.rj_calendar_access(x.id,false) then raise exception 'Invalid or expired check-in'; end if;
 insert into public.rj_calendar_attendance values(x.id,auth.uid(),'qr',auth.uid(),now()) on conflict do nothing; return x.title;
end $$;
create function public.rj_calendar_back(e uuid,people uuid[]) returns void language plpgsql security definer set search_path='' as $$
declare u uuid; d uuid;
begin
 select department_id into d from public.rj_calendar_events where id=e and starts_at<=now() and not cancelled and attendance_enabled;
 if d is null or not public.rj_calendar_access(e,true) or coalesce(cardinality(people),0) not between 1 and 250 then raise exception 'Not authorized'; end if;
 foreach u in array people loop
 if not public.rj_calendar_audience(e,u) then raise exception 'Attendee is not authorized for this event'; end if;
 insert into public.rj_calendar_attendance values(e,u,'officer',auth.uid(),now()) on conflict do nothing;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'calendar attendance entered',jsonb_build_object('event',e,'member',u));
 end loop;
end $$;
create function public.rj_calendar_invitable(e uuid) returns table(user_id uuid,display_name text) language sql stable security definer set search_path='' as $$ select m.user_id,p.display_name from public.rj_calendar_events c join public.memberships m on m.department_id=c.department_id join public.profiles p on p.id=m.user_id where c.id=e and public.rj_calendar_access(e,true) and public.rj_calendar_audience(e,m.user_id) order by p.display_name $$;
revoke all on function public.rj_calendar_audience(uuid,uuid),public.rj_calendar_access(uuid,boolean),public.rj_calendar_create(uuid,text,text,timestamptz,integer,text,text,text,uuid[],text[],boolean,boolean,boolean,integer),public.rj_calendar_reply(uuid,text),public.rj_calendar_count(uuid),public.rj_calendar_cancel(uuid),public.rj_calendar_open(uuid),public.rj_calendar_checkin(uuid),public.rj_calendar_back(uuid,uuid[]),public.rj_calendar_invitable(uuid) from public,anon,authenticated;
grant execute on function public.rj_calendar_access(uuid,boolean),public.rj_calendar_create(uuid,text,text,timestamptz,integer,text,text,text,uuid[],text[],boolean,boolean,boolean,integer),public.rj_calendar_reply(uuid,text),public.rj_calendar_count(uuid),public.rj_calendar_cancel(uuid),public.rj_calendar_open(uuid),public.rj_calendar_checkin(uuid),public.rj_calendar_back(uuid,uuid[]),public.rj_calendar_invitable(uuid) to authenticated;
commit;
