begin;
alter table public.rj_sessions add column cancelled boolean not null default false;
create table public.rj_event_notices (
 id uuid primary key default gen_random_uuid(),
 event_type text not null,
 event_id uuid not null,
 user_id uuid not null references public.profiles(id),
 department_name text not null,
 title text not null,
 starts_at timestamptz not null,
 created_at timestamptz not null default now(),
 read_at timestamptz,
 unique(event_type,event_id,user_id)
);
alter table public.rj_event_notices enable row level security;
revoke all on public.rj_event_notices from public,anon,authenticated;
grant select on public.rj_event_notices to authenticated;
create policy rj_event_notice_own on public.rj_event_notices for select to authenticated using(user_id=auth.uid());
create function public.rj_event_notice_read(n uuid) returns void language sql security definer set search_path='' as $$
 update public.rj_event_notices set read_at=coalesce(read_at,now()) where id=n and user_id=auth.uid();
$$;
create function public.rj_cancel_notice_trigger() returns trigger language plpgsql security definer set search_path='' as $$
declare kind text; people uuid[]; dept_name text;
begin
 if old.cancelled or not new.cancelled then return new; end if;
 select name into dept_name from public.departments where id=new.department_id;
 if tg_table_name='rj_training_events' then
  kind:='training';
  select array_agg(distinct u) into people from (
   select m.user_id u from public.memberships m where m.department_id=new.department_id and m.status='active'
   union
   select r.user_id from public.rj_training_rsvp r where r.event_id=new.id and r.response in ('yes','maybe') and public.rj_training_eligible(new.id,r.user_id,r.representing_department)
  ) x;
  delete from public.rj_training_codes where event_id=new.id;
 elsif tg_table_name='rj_calendar_events' then
  kind:='event';
  select array_agg(m.user_id) into people from public.memberships m where m.department_id=new.department_id and m.status='active' and public.rj_calendar_audience(new.id,m.user_id);
  delete from public.rj_calendar_codes where event_id=new.id;
 else
  kind:='session';
  select array_agg(m.user_id) into people from public.memberships m where m.department_id=new.department_id and m.status='active';
  delete from public.rj_session_codes where session_id=new.id;
 end if;
 insert into public.rj_event_notices(event_type,event_id,user_id,department_name,title,starts_at)
 select kind,new.id,u,dept_name,new.title,new.starts_at from unnest(coalesce(people,'{}'::uuid[])) u
 on conflict(event_type,event_id,user_id) do nothing;
 return new;
end $$;
create trigger rj_training_cancel_notice after update of cancelled on public.rj_training_events for each row execute function public.rj_cancel_notice_trigger();
create trigger rj_calendar_cancel_notice after update of cancelled on public.rj_calendar_events for each row execute function public.rj_cancel_notice_trigger();
create trigger rj_session_cancel_notice after update of cancelled on public.rj_sessions for each row execute function public.rj_cancel_notice_trigger();
create function public.rj_cancel_session(e uuid) returns void language plpgsql security definer set search_path='' as $$
declare d uuid;
begin
 select department_id into d from public.rj_sessions where id=e and not cancelled for update;
 if d is null or not public.rj_can(d,'attendance') or not public.rj_module(d,'attendance') then raise exception 'Session unavailable'; end if;
 update public.rj_sessions set cancelled=true where id=e;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'session cancelled',jsonb_build_object('session',e));
end $$;
create function public.rj_session_cancel_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.rj_sessions where id=new.session_id and not cancelled for update;
 if not found then raise exception 'Session cancelled'; end if;
 return new;
end $$;
create trigger rj_session_code_cancel_guard before insert or update on public.rj_session_codes for each row execute function public.rj_session_cancel_guard();
create trigger rj_session_attendance_cancel_guard before insert or update on public.rj_session_attendance for each row execute function public.rj_session_cancel_guard();
revoke all on function public.rj_cancel_notice_trigger(),public.rj_session_cancel_guard(),public.rj_cancel_session(uuid),public.rj_event_notice_read(uuid) from public,anon,authenticated;
grant execute on function public.rj_cancel_session(uuid),public.rj_event_notice_read(uuid) to authenticated;
commit;
