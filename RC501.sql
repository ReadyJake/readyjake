begin;
-- Requires RC489 through RC500 and Supabase Cron (pg_cron). Run as postgres.
create extension if not exists pg_cron;
create table if not exists public.rj_event_auto_settings (
 department_id uuid primary key references public.departments(id) on delete cascade,
 enabled boolean not null default true,
 before_minutes integer not null default 30 check(before_minutes between 0 and 30),
 after_minutes integer not null default 120 check(after_minutes between 0 and 240),
 training boolean not null default true, meetings boolean not null default true,
 work_sessions boolean not null default true, calendar boolean not null default true,
 station boolean not null default true
);
create table if not exists public.rj_event_auto_state (
 department_id uuid not null references public.departments(id) on delete cascade,
 kind text not null check(kind in ('training','session','calendar')),
 event_id uuid not null, token uuid, closed boolean not null default false,
 starts_at timestamptz not null, expires_at timestamptz not null,
 primary key(kind,event_id)
);
alter table public.rj_event_auto_settings enable row level security;
alter table public.rj_event_auto_state enable row level security;
revoke all on public.rj_event_auto_settings,public.rj_event_auto_state from public,anon,authenticated;
-- Only verified, active departments and department-wide events; no restricted calendar events.
create or replace view public.rj_event_auto_candidates as
with events as (
 select t.department_id,'training'::text kind,t.id event_id,t.title,t.starts_at,t.planned_minutes duration,'training'::text category
 from public.rj_training_events t where not t.cancelled and public.rj_module(t.department_id,'training_calendar')
 union all
 select s.department_id,'session',s.id,s.title,s.starts_at,s.minutes,s.kind::text
 from public.rj_sessions s where not s.cancelled and public.rj_module(s.department_id,'attendance')
 union all
 select c.department_id,'calendar',c.id,c.title,c.starts_at,c.minutes,c.category::text
 from public.rj_calendar_events c where not c.cancelled and c.audience='all' and c.attendance_enabled and c.qr_enabled and public.rj_module(c.department_id,'training_calendar')
)
select e.*, e.starts_at-make_interval(mins=>coalesce(p.before_minutes,30)) opens_at,
 e.starts_at+make_interval(mins=>(e.duration+coalesce(p.after_minutes,120))::integer) expires_at,
 coalesce(p.station,true) station
from events e join public.departments d on d.id=e.department_id and d.verified and d.archived_at is null
left join public.rj_event_auto_settings p on p.department_id=e.department_id
where coalesce(p.enabled,true) and case e.kind when 'training' then coalesce(p.training,true)
 when 'session' then case when e.category='meeting' then coalesce(p.meetings,true) when e.category='work' then coalesce(p.work_sessions,true) else false end
 else coalesce(p.calendar,true) end;
revoke all on public.rj_event_auto_candidates from public,anon,authenticated;
create or replace function public.rj_event_auto_expire(k text,e uuid,t uuid) returns void
language plpgsql security definer set search_path='' as $$ begin
 if k='training' then update public.rj_training_codes set expires_at=least(expires_at,now()) where event_id=e and token=t;
 elsif k='session' then update public.rj_session_codes set expires_at=least(expires_at,now()) where session_id=e and token=t;
 elsif k='calendar' then update public.rj_calendar_codes set expires_at=least(expires_at,now()) where event_id=e and token=t; end if;
end $$;
create or replace function public.rj_event_auto_tick() returns void
language plpgsql security definer set search_path='' as $$
declare x record; a record; tok uuid; oldtok uuid; oldexp timestamptz;
begin
 perform pg_advisory_xact_lock(hashtext('rj-event-auto-501'));
 delete from public.rj_event_auto_state s where s.closed and not exists(select 1 from public.rj_event_auto_candidates c where c.kind=s.kind and c.event_id=s.event_id and c.starts_at=s.starts_at and c.expires_at>now());
 -- Revoke automation-owned tokens after cancellation, reschedule, opt-out, or expiry.
 for a in select s.* from public.rj_event_auto_state s where not s.closed and not exists(
 select 1 from public.rj_event_auto_candidates c where c.kind=s.kind and c.event_id=s.event_id and c.department_id=s.department_id and c.starts_at=s.starts_at and c.opens_at<=now() and c.expires_at>now()) loop
 perform public.rj_event_auto_expire(a.kind,a.event_id,a.token);
 delete from public.rj_event_auto_state where kind=a.kind and event_id=a.event_id;
 end loop;
 for x in select * from public.rj_event_auto_candidates where opens_at<=now() and expires_at>now() order by starts_at loop
 select * into a from public.rj_event_auto_state where kind=x.kind and event_id=x.event_id;
 if found and a.closed then continue; end if;
 oldtok:=null;oldexp:=null;
 if x.kind='training' then select token,expires_at into oldtok,oldexp from public.rj_training_codes where event_id=x.event_id for update;
 elsif x.kind='session' then select token,expires_at into oldtok,oldexp from public.rj_session_codes where session_id=x.event_id for update;
 else select token,expires_at into oldtok,oldexp from public.rj_calendar_codes where event_id=x.event_id for update; end if;
 -- Adopt an existing manual token instead of invalidating a displayed QR.
 tok:=case when oldexp>now() then oldtok else gen_random_uuid() end;
 if x.kind='training' then insert into public.rj_training_codes(event_id,token,expires_at) values(x.event_id,tok,x.expires_at) on conflict(event_id) do update set token=case when rj_training_codes.expires_at>now() then rj_training_codes.token else excluded.token end,expires_at=excluded.expires_at returning token into tok;
 elsif x.kind='session' then insert into public.rj_session_codes(session_id,token,expires_at) values(x.event_id,tok,x.expires_at) on conflict(session_id) do update set token=case when rj_session_codes.expires_at>now() then rj_session_codes.token else excluded.token end,expires_at=excluded.expires_at returning token into tok;
 else insert into public.rj_calendar_codes(event_id,token,expires_at) values(x.event_id,tok,x.expires_at) on conflict(event_id) do update set token=case when rj_calendar_codes.expires_at>now() then rj_calendar_codes.token else excluded.token end,expires_at=excluded.expires_at returning token into tok; end if;
 insert into public.rj_event_auto_state(department_id,kind,event_id,token,starts_at,expires_at) values(x.department_id,x.kind,x.event_id,tok,x.starts_at,x.expires_at)
 on conflict(kind,event_id) do update set token=excluded.token,starts_at=excluded.starts_at,expires_at=excluded.expires_at,department_id=excluded.department_id;
 end loop;
end $$;
-- Board uses live token rows, not stale snapshots; private station secret is still required.
create or replace function public.rj_station_board_auto(s uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare b jsonb; d uuid; q jsonb;
begin
 b:=public.rj_station_board_multi(s); if b is null or jsonb_typeof(b)<>'object' then return null; end if;
 select department_id into d from public.rj_station_displays where secret=s and not revoked;
 if not found then return null; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',c.event_id,'title',c.title,'category','event','param',k.param,'token',k.token,'expires_at',k.expires_at,'starts_at',c.starts_at) order by c.starts_at,c.event_id),'[]'::jsonb) into q
 from public.rj_event_auto_candidates c join public.rj_event_auto_state a on a.kind=c.kind and a.event_id=c.event_id and not a.closed
 join lateral (
 select 'training_checkin'::text param,token,expires_at from public.rj_training_codes where c.kind='training' and event_id=c.event_id
 union all select 'checkin',token,expires_at from public.rj_session_codes where c.kind='session' and session_id=c.event_id
 union all select 'calendar_checkin',token,expires_at from public.rj_calendar_codes where c.kind='calendar' and event_id=c.event_id
 ) k on true where c.department_id=d and c.station and c.opens_at<=now() and c.expires_at>now() and k.expires_at>now();
 return b||jsonb_build_object('event_qrs',q);
end $$;
-- Admin settings: explicit permission boundary; no public access to token tables.
create or replace function public.rj_event_auto_config(d uuid,p jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.rj_event_auto_settings%rowtype;
begin
 if auth.uid() is null or public.is_admin(d) is distinct from true then raise exception 'Department administrator required'; end if;
 insert into public.rj_event_auto_settings(department_id) values(d) on conflict do nothing;
 if p is not null then
 update public.rj_event_auto_settings set enabled=(p->>'enabled')::boolean,before_minutes=(p->>'before_minutes')::integer,after_minutes=(p->>'after_minutes')::integer,training=(p->>'training')::boolean,meetings=(p->>'meetings')::boolean,work_sessions=(p->>'work_sessions')::boolean,calendar=(p->>'calendar')::boolean,station=(p->>'station')::boolean where department_id=d;
 end if;
 select * into r from public.rj_event_auto_settings where department_id=d; return to_jsonb(r);
end $$;
-- Admin can close/reopen automatic attendance for individual currently scheduled events.
create or replace function public.rj_event_auto_manage(d uuid,k text default null,e uuid default null, action text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c record; tok uuid;
begin
 if auth.uid() is null or public.is_admin(d) is distinct from true then raise exception 'Department administrator required'; end if;
 perform pg_advisory_xact_lock(hashtext('rj-event-auto-501'));
 if action is not null then
 select * into c from public.rj_event_auto_candidates where department_id=d and kind=k and event_id=e and opens_at<=now() and expires_at>now();
 if not found then raise exception 'Event outside automatic attendance window'; end if;
 if action='close' then
 -- Close the current token, including one manually refreshed since the last tick.
 if k='training' then select token into tok from public.rj_training_codes where event_id=e for update;
 elsif k='session' then select token into tok from public.rj_session_codes where session_id=e for update;
 else select token into tok from public.rj_calendar_codes where event_id=e for update; end if;
 perform public.rj_event_auto_expire(k,e,tok);
 insert into public.rj_event_auto_state(department_id,kind,event_id,token,closed,starts_at,expires_at) values(d,k,e,tok,true,c.starts_at,c.expires_at)
 on conflict(kind,event_id) do update set closed=true,token=excluded.token,starts_at=excluded.starts_at,expires_at=excluded.expires_at;
 elsif action='reopen' then
 delete from public.rj_event_auto_state where department_id=d and kind=k and event_id=e and closed;
 -- Next scheduled run issues or adopts the token.
 else raise exception 'Invalid action'; end if;
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('kind',x.kind,'id',x.event_id,'title',x.title,'starts_at',x.starts_at,'expires_at',x.expires_at,'closed',coalesce(a.closed,false),'active',a.token is not null and not coalesce(a.closed,false)) order by x.starts_at),'[]'::jsonb)
 from public.rj_event_auto_candidates x left join public.rj_event_auto_state a on a.kind=x.kind and a.event_id=x.event_id where x.department_id=d and x.opens_at<=now() and x.expires_at>now());
end $$;
revoke all on function public.rj_event_auto_manage(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.rj_event_auto_manage(uuid,text,uuid,text) to authenticated;
-- In-app reminder metadata only; no QR tokens or restricted event disclosure.
create or replace function public.rj_event_auto_reminders(d uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('title',x.title,'starts_at',x.starts_at) order by x.starts_at),'[]'::jsonb)
 from public.rj_event_auto_candidates x join public.rj_event_auto_state a on a.kind=x.kind and a.event_id=x.event_id and not a.closed
 where auth.uid() is not null and public.is_member(d) and x.department_id=d and x.opens_at<=now() and x.expires_at>now() and a.expires_at>now()
 and case x.kind when 'training' then public.rj_event_access(x.event_id,false) when 'calendar' then public.rj_calendar_access(x.event_id,false) else true end;
$$;
revoke all on function public.rj_event_auto_reminders(uuid) from public,anon,authenticated;
grant execute on function public.rj_event_auto_reminders(uuid) to authenticated;
-- Cancelled legacy sessions must reject scans even before the cron cleanup.
create or replace function public.rj_checkin(tok uuid) returns text
language plpgsql security definer set search_path='' as $$
declare s public.rj_sessions%rowtype;
begin
 select a.* into s from public.rj_sessions a join public.rj_session_codes c on c.session_id=a.id where c.token=tok and c.expires_at>now() and not a.cancelled;
 if not found or auth.uid() is null or public.is_member(s.department_id) is distinct from true or public.rj_module(s.department_id,'attendance') is distinct from true then raise exception 'Invalid or expired check-in, or membership not authorized'; end if;
 insert into public.rj_session_attendance values(s.id,auth.uid(),'qr',auth.uid(),now()) on conflict do nothing; return s.title;
end $$;
revoke all on function public.rj_event_auto_expire(text,uuid,uuid),public.rj_event_auto_tick(),public.rj_station_board_auto(uuid),public.rj_event_auto_config(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.rj_station_board_auto(uuid) to anon,authenticated;
grant execute on function public.rj_event_auto_config(uuid,jsonb) to authenticated;
-- Same named cron job is updated on reinstallation. No browser required.
select cron.schedule('readyjake-event-qr-501','* * * * *','select public.rj_event_auto_tick();');
notify pgrst,'reload schema';
commit;
