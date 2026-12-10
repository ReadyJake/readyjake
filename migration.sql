begin;
create table public.rj_training_events (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null references public.departments(id),
 title text not null check(length(trim(title)) between 1 and 150),
 starts_at timestamptz not null,
 location text not null default '',
 planned_minutes integer not null check(planned_minutes between 1 and 1440),
 cancelled boolean not null default false,
 created_by uuid not null default auth.uid() references public.profiles(id)
);
create table public.rj_training_rsvp (
 event_id uuid references public.rj_training_events(id),
 user_id uuid references public.profiles(id),
 response text not null check(response in ('yes','no','maybe')),
 primary key(event_id,user_id)
);
create table public.rj_training_records (
 event_id uuid references public.rj_training_events(id),
 user_id uuid references public.profiles(id),
 minutes integer not null check(minutes between 1 and 1440),
 verified_by uuid not null references public.profiles(id),
 verified_at timestamptz not null default now(),
 primary key(event_id,user_id)
);
create function public.rj_module(d uuid,k text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.modules where department_id=d and module=k and enabled)
$$;
create function public.rj_event_access(e uuid, admin_only boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rj_training_events t where t.id=e
 and public.rj_module(t.department_id,'training_calendar')
 and case when admin_only then public.is_admin(t.department_id) else public.is_member(t.department_id) end)
$$;
alter table public.rj_training_events enable row level security;
alter table public.rj_training_rsvp enable row level security;
alter table public.rj_training_records enable row level security;
revoke all on public.rj_training_events,public.rj_training_rsvp,public.rj_training_records from public,anon,authenticated;
grant select on public.rj_training_events,public.rj_training_rsvp,public.rj_training_records to authenticated;
grant insert(department_id,title,starts_at,location,planned_minutes) on public.rj_training_events to authenticated;
grant update(cancelled) on public.rj_training_events to authenticated;
create policy rj_event_read on public.rj_training_events for select to authenticated using(public.is_member(department_id) and public.rj_module(department_id,'training_calendar'));
create policy rj_event_insert on public.rj_training_events for insert to authenticated with check(public.is_admin(department_id) and public.rj_module(department_id,'training_calendar') and created_by=auth.uid());
create policy rj_event_cancel on public.rj_training_events for update to authenticated using(public.is_admin(department_id) and public.rj_module(department_id,'training_calendar')) with check(public.is_admin(department_id) and public.rj_module(department_id,'training_calendar'));
create policy rj_rsvp_read on public.rj_training_rsvp for select to authenticated using(public.rj_event_access(event_id,false) and (user_id=auth.uid() or public.rj_event_access(event_id,true)));
create policy rj_record_read on public.rj_training_records for select to authenticated using(user_id=auth.uid() or public.rj_event_access(event_id,true));
create function public.rj_rsvp(e uuid,r text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.rj_event_access(e,false) or not exists(select 1 from public.rj_training_events where id=e and not cancelled and starts_at>now()) then raise exception 'Event not available for RSVP'; end if;
 insert into public.rj_training_rsvp values(e,auth.uid(),r) on conflict(event_id,user_id) do update set response=excluded.response;
end $$;
create function public.rj_verify_training(e uuid,u uuid,m integer) returns void language plpgsql security definer set search_path='' as $$
declare d uuid;
begin
 select department_id into d from public.rj_training_events where id=e and not cancelled and starts_at<=now() for update;
 if d is null or not public.is_admin(d) or not public.rj_module(d,'training_calendar') or not public.rj_module(d,'training_records') or u=auth.uid() or not exists(select 1 from public.memberships where department_id=d and user_id=u and status='active') then raise exception 'Cannot verify attendance (requires another authorized officer for your own record)'; end if;
 insert into public.rj_training_records(event_id,user_id,minutes,verified_by) values(e,u,m,auth.uid()) on conflict(event_id,user_id) do update set minutes=excluded.minutes,verified_by=excluded.verified_by,verified_at=now();
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'training verified',jsonb_build_object('event',e,'member',u,'minutes',m));
end $$;
create function public.rj_my_training() returns table(title text,department text,starts_at timestamptz,minutes integer,verified_at timestamptz) language sql stable security definer set search_path='' as $$
 select e.title,d.name,e.starts_at,r.minutes,r.verified_at from public.rj_training_records r join public.rj_training_events e on e.id=r.event_id join public.departments d on d.id=e.department_id where r.user_id=auth.uid() order by e.starts_at desc
$$;
revoke all on function public.rj_module(uuid,text),public.rj_event_access(uuid,boolean),public.rj_rsvp(uuid,text),public.rj_verify_training(uuid,uuid,integer),public.rj_my_training() from public,anon,authenticated;
grant execute on function public.rj_module(uuid,text),public.rj_event_access(uuid,boolean),public.rj_rsvp(uuid,text),public.rj_verify_training(uuid,uuid,integer),public.rj_my_training() to authenticated;
commit;
