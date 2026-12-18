-- RC515: department monthly/annual report drafts; admin review; no clinical data.
begin;
set local lock_timeout='10s';
create table if not exists public.rj515_reports (
 department_id uuid not null references public.departments(id) on delete cascade,
 period text not null check(period in ('month','year')),
 period_start date not null,
 payload jsonb not null,
 generated_at timestamptz not null default now(),
 approved_at timestamptz,
 approved_by uuid references public.profiles(id) on delete set null,
 primary key(department_id,period,period_start),
 check((period='month' and extract(day from period_start)=1) or
       (period='year' and extract(day from period_start)=1 and extract(month from period_start)=1))
);
alter table public.rj515_reports enable row level security;
revoke all on public.rj515_reports from public,anon,authenticated;

-- Internal only. UTC periods match the existing administrative reports.
create or replace function public.rj515_build(d uuid, p text, a date)
returns jsonb language plpgsql stable security definer set search_path='' set timezone='UTC' as $$
declare
 b date; start_ts timestamptz; end_ts timestamptz;
 calls boolean; training boolean; hosted boolean; sessions boolean; cal boolean;
 qual boolean; inspections boolean; maint boolean; apparatus boolean;
 result jsonb; people jsonb; v jsonb;
begin
 if p is null or p not in ('month','year') or a is null or a<date '1900-01-01'
 or a>current_date or extract(day from a)<>1 or (p='year' and extract(month from a)<>1)
 then raise exception 'Invalid reporting period'; end if;
 if not exists(select 1 from public.departments x where x.id=d and x.verified and x.archived_at is null)
 or not coalesce(public.rj_module(d,'reports'),false) then raise exception 'Reporting unavailable'; end if;
 b:=(a+case when p='month' then interval '1 month' else interval '1 year' end)::date;
 start_ts:=a::timestamp at time zone 'UTC'; end_ts:=b::timestamp at time zone 'UTC';
 calls:=coalesce(public.rj_module(d,'calls'),false);
 training:=coalesce(public.rj_module(d,'training_records'),false);
 hosted:=training and coalesce(public.rj_module(d,'training_calendar'),false);
 sessions:=coalesce(public.rj_module(d,'attendance'),false);
 cal:=coalesce(public.rj_module(d,'training_calendar'),false);
 qual:=coalesce(public.rj_module(d,'personnel'),false);
 inspections:=coalesce(public.rj_module(d,'inspections'),false);
 maint:=coalesce(public.rj_module(d,'maintenance'),false);
 apparatus:=coalesce(public.rj_module(d,'apparatus'),false);
 with ev as (
 select c.id,'call'::text src,'incidents'::text kind from public.rj_calls c
 where calls and c.department_id=d and not c.cancelled and c.started_at>=start_ts and c.started_at<end_ts and c.started_at<=now()
 union all select t.id,'training','training' from public.rj_training_events t
 where hosted and t.department_id=d and not t.cancelled and t.starts_at>=start_ts and t.starts_at<end_ts and t.starts_at<=now()
 union all select s.id,'session',case when lower(s.kind::text)='meeting' then 'meetings' else 'work_sessions' end
 from public.rj_sessions s where sessions and s.department_id=d and not s.cancelled and lower(s.kind::text) in ('meeting','work') and s.starts_at>=start_ts and s.starts_at<end_ts and s.starts_at<=now()
 union all select e.id,'calendar',case when lower(e.category::text)='department meeting' then 'meetings' when lower(e.category::text)='work session' then 'work_sessions' else 'community_other_events' end
 from public.rj_calendar_events e where cal and e.department_id=d and e.audience='all' and not e.cancelled and e.starts_at>=start_ts and e.starts_at<end_ts and e.starts_at<=now()
 ), att as (
 select e.kind,e.id,a2.user_id,a2.minutes from ev e join public.rj_call_attendance a2 on e.src='call' and a2.call_id=e.id and a2.department_id=d
 union all select e.kind,e.id,r.user_id,r.minutes from ev e join public.rj_training_records r on e.src='training' and r.event_id=e.id
 union all select e.kind,e.id,r.user_id,null::integer from ev e join public.rj_session_attendance r on e.src='session' and r.session_id=e.id
 union all select e.kind,e.id,r.user_id,null::integer from ev e join public.rj_calendar_attendance r on e.src='calendar' and r.event_id=e.id
 ), manual as (
 select m.user_id,m.minutes from public.rj_manual_training m where training and m.department_id=d and m.status='verified' and m.completed_on>=a and m.completed_on<b and m.completed_on<=current_date
 ), counts as (
 select count(*) filter(where kind='incidents') incidents,count(*) filter(where kind='training') hosted_training,
 count(*) filter(where kind='meetings') meetings,count(*) filter(where kind='work_sessions') work_sessions,
 count(*) filter(where kind='community_other_events') other_events from ev
 ), roster as (
 select m.user_id,pr.display_name,pr.department_managed,m.status from public.memberships m join public.profiles pr on pr.id=m.user_id
 where m.department_id=d and (m.status='active' or exists(select 1 from att where user_id=m.user_id) or exists(select 1 from manual where user_id=m.user_id))
 ), ac as (
 select user_id,count(distinct id) filter(where kind='incidents') incidents,count(distinct id) filter(where kind='training') trainings,
 count(distinct id) filter(where kind='meetings') meetings,count(distinct id) filter(where kind='work_sessions') work_sessions,
 count(distinct id) filter(where kind='community_other_events') other_events,coalesce(sum(minutes) filter(where kind='training'),0) minutes, sum(minutes) filter(where kind='incidents') incident_minutes from att group by user_id
 ), mc as (select user_id,sum(minutes) minutes from manual group by user_id)
 select coalesce(jsonb_agg(jsonb_build_object(
 'member',r.display_name,'account',case when r.department_managed then 'Department-managed' else 'Registered' end,'membership',r.status,
 'incidents',case when calls then coalesce(ac.incidents,0) end,
 'incident_participation_pct',case when calls and c.incidents>0 then round(100.0*coalesce(ac.incidents,0)/c.incidents,1) end,
 'recorded_incident_hours',case when calls then round(ac.incident_minutes/60.0,2) end,
 'hosted_training',case when hosted then coalesce(ac.trainings,0) end,
 'verified_training_hours',case when training then round((coalesce(ac.minutes,0)+coalesce(mc.minutes,0))/60.0,2) end,
 'meetings',case when sessions or cal then coalesce(ac.meetings,0) end,
 'work_sessions',case when sessions or cal then coalesce(ac.work_sessions,0) end,
 'other_events',case when cal then coalesce(ac.other_events,0) end,
 'current_verified_credentials',case when qual then (select count(*) from public.rj_qualifications q where q.department_id=d and q.user_id=r.user_id and q.status='verified') end,
 'current_expired_credentials',case when qual then (select count(*) from public.rj_qualifications q where q.department_id=d and q.user_id=r.user_id and q.status='verified' and q.expires_on<current_date) end
 ) order by r.display_name,r.user_id),'[]'::jsonb)
 into people from roster r cross join counts c left join ac on ac.user_id=r.user_id left join mc on mc.user_id=r.user_id;
 -- Separate summary counts include all historical participation, not just the current roster.
 result:=jsonb_build_object('period',p,'start',a,'end',b-1,'as_of',now(),'timezone','UTC','members',people);
 if calls then
 with c as (select x.id,x.cancelled,x.kind,coalesce(x.call_category,x.dispatch_category,case when x.incident_number like 'WORF %' then 'fire' when x.incident_number like 'WORM %' then 'ems' else 'unclassified' end) category
 from public.rj_calls x where x.department_id=d and x.started_at>=start_ts and x.started_at<end_ts and x.started_at<=now()),
 svc as (select c.id,c.cancelled,s.service,coalesce(r.response_status,'undetermined') st,r.dispatched_at,r.scene_at,r.signon_at,r.apparatus_at,r.clear_at
 from c left join lateral (select unnest(case c.category when 'both' then array['fire','ems'] when 'fire' then array['fire'] when 'ems' then array['ems'] else array[null::text] end) service union select z.service from public.rj_response_metrics z where z.call_id=c.id) s on true
 left join public.rj_response_metrics r on r.call_id=c.id and r.service=s.service),
 states as (select id,bool_or(st='responded') responded,bool_or(st='undetermined') unknown,bool_or(st='no_response') no_response from svc group by id)
 select jsonb_build_object('unique_incidents',count(*),'mutual_aid_type_matches',count(*) filter(where not c.cancelled and c.kind ~* 'mutual[[:space:]-]+aid'),
 'recorded_incident_person_hours',(select round(coalesce(sum(q.minutes),0)/60.0,2) from public.rj_call_attendance q join c cx on cx.id=q.call_id where q.department_id=d and not cx.cancelled),
 'incident_attendance_with_duration',(select count(q.minutes) from public.rj_call_attendance q join c cx on cx.id=q.call_id where q.department_id=d and not cx.cancelled),
 'administratively_cancelled',count(*) filter(where c.cancelled),
 'fire_incidents',(select count(*) from svc where service='fire' and not cancelled),
 'ems_incidents',(select count(*) from svc where service='ems' and not cancelled),
 'responded',count(*) filter(where not c.cancelled and s.responded),
 'confirmed_no_response',count(*) filter(where not c.cancelled and not s.responded and not s.unknown and s.no_response),
 'undetermined',count(*) filter(where not c.cancelled and not s.responded and s.unknown),
 'service_cancelled_only',count(*) filter(where not c.cancelled and not s.responded and not s.unknown and not s.no_response))
 into v from c join states s on s.id=c.id;
 result:=result||jsonb_build_object('incidents',v);
 with r as (select m.* from public.rj_response_metrics m join public.rj_calls c on c.id=m.call_id where c.department_id=d and not c.cancelled and c.started_at>=start_ts and c.started_at<end_ts and c.started_at<=now() and m.response_status='responded')
 select coalesce(jsonb_agg(to_jsonb(z) order by z.service),'[]'::jsonb) into v from (
 select service,count(scene_at) as arrival_samples,round(avg(extract(epoch from scene_at-dispatched_at)/60),2) as avg_dispatch_to_scene_min,
 count(signon_at) as signon_samples,round(avg(extract(epoch from signon_at-dispatched_at)/60),2) as avg_dispatch_to_signon_min,
 count(apparatus_at) as apparatus_samples,round(avg(extract(epoch from apparatus_at-dispatched_at)/60),2) as avg_dispatch_to_apparatus_min,
 count(clear_at) as clear_samples,round(avg(extract(epoch from clear_at-scene_at)/60),2) as avg_on_scene_min from r group by service) z;
 result:=result||jsonb_build_object('response',v);
 end if;
 if training then
 with credits as (
 select r.minutes from public.rj_training_records r join public.rj_training_events t on t.id=r.event_id where hosted and t.department_id=d and not t.cancelled and t.starts_at>=start_ts and t.starts_at<end_ts and t.starts_at<=now()
 union all select m.minutes from public.rj_manual_training m where m.department_id=d and m.status='verified' and m.completed_on>=a and m.completed_on<b and m.completed_on<=current_date)
 select jsonb_build_object('hosted_sessions',case when hosted then (select count(*) from public.rj_training_events t where t.department_id=d and not t.cancelled and t.starts_at>=start_ts and t.starts_at<end_ts and t.starts_at<=now()) end,'verified_entries',count(*),'verified_person_hours',round(coalesce(sum(minutes),0)/60.0,2)) into v from credits;
 result:=result||jsonb_build_object('training',v);
 end if;
 if sessions or cal then
 with events as (
 select case when lower(s.kind::text)='meeting' then 'meeting' else 'work' end kind from public.rj_sessions s where sessions and s.department_id=d and not s.cancelled and lower(s.kind::text) in ('meeting','work') and s.starts_at>=start_ts and s.starts_at<end_ts and s.starts_at<=now()
 union all select case when lower(e.category::text)='department meeting' then 'meeting' when lower(e.category::text)='work session' then 'work' else 'other' end from public.rj_calendar_events e where cal and e.department_id=d and e.audience='all' and not e.cancelled and e.starts_at>=start_ts and e.starts_at<end_ts and e.starts_at<=now())
 select jsonb_build_object('meetings',count(*) filter(where kind='meeting'),'work_sessions',count(*) filter(where kind='work'),'community_other_events',count(*) filter(where kind='other')) into v from events;
 result:=result||jsonb_build_object('administration',v);
 end if;
 select jsonb_build_object('permits_recorded',count(*),'permits_revoked_current_status',count(*) filter(where status='revoked')) into v from public.rj_burn_permits where department_id=d and created_at>=start_ts and created_at<end_ts;
 result:=result||jsonb_build_object('burn_permits',v);
 if qual then
 select jsonb_build_object('verified',count(*) filter(where q.status='verified'),'expired',count(*) filter(where q.status='verified' and q.expires_on<current_date),'pending',count(*) filter(where q.status='pending'),'expiring_90_days',count(*) filter(where q.status='verified' and q.expires_on between current_date and current_date+90)) into v
 from public.rj_qualifications q join public.memberships m on m.department_id=q.department_id and m.user_id=q.user_id and m.status='active' where q.department_id=d;
 result:=result||jsonb_build_object('current_credentials',v);
 end if;
 if inspections then
 select jsonb_build_object('inspections',count(*),'results_recorded',count(result)) into v from public.rj_apparatus_inspections where department_id=d and inspected_at>=start_ts and inspected_at<end_ts;
 result:=result||jsonb_build_object('inspections',v);
 end if;
 if maint then
 select jsonb_build_object('orders_opened',count(*) filter(where reported_at>=start_ts and reported_at<end_ts),
 'currently_open_orders',count(*) filter(where status not in ('Resolved','Cancelled')),
 'currently_open_apparatus_deficiencies',count(*) filter(where apparatus_id is not null and status not in ('Resolved','Cancelled'))) into v from public.rj_maintenance_orders where department_id=d;
 result:=result||jsonb_build_object('maintenance',v);
 end if;
 if apparatus then
 select coalesce(jsonb_agg(to_jsonb(z) order by z.status),'[]'::jsonb) into v from (select status,count(*) units from public.rj_apparatus where department_id=d group by status) z;
 result:=result||jsonb_build_object('current_apparatus',v);
 end if;
 return result;
end $$;

create or replace function public.rj515_report(d uuid,p text,a date,action text)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare r public.rj515_reports%rowtype; b date;
begin
 if auth.uid() is null or not exists(select 1 from public.memberships m where m.department_id=d and m.user_id=auth.uid() and m.status='active' and m.role='admin')
 or not exists(select 1 from public.departments x where x.id=d and x.verified and x.archived_at is null)
 or not coalesce(public.rj_module(d,'reports'),false) then raise exception 'Department administrator and reporting module required'; end if;
 if p is null or p not in ('month','year') or a is null or a<date '1900-01-01' or a>current_date or extract(day from a)<>1 or (p='year' and extract(month from a)<>1)
 or action is null or action not in ('load','refresh','approve','reopen') then raise exception 'Invalid reporting request'; end if;
 b:=(a+case when p='month' then interval '1 month' else interval '1 year' end)::date;
 -- Lock one period so approval, regeneration and scheduled drafts cannot race.
 perform pg_advisory_xact_lock(hashtextextended(d::text||':'||p||':'||a::text,515));
 select * into r from public.rj515_reports x where x.department_id=d and x.period=p and x.period_start=a for update;
 if action='load' and not found then
 insert into public.rj515_reports(department_id,period,period_start,payload) values(d,p,a,public.rj515_build(d,p,a)) returning * into r;
 elsif action='refresh' then
 if r.approved_at is not null then raise exception 'Reopen approved report before refreshing'; end if;
 insert into public.rj515_reports(department_id,period,period_start,payload) values(d,p,a,public.rj515_build(d,p,a))
 on conflict(department_id,period,period_start) do update set payload=excluded.payload,generated_at=now() returning * into r;
 elsif action='approve' then
 if r.department_id is null or r.approved_at is not null or b>current_date then raise exception 'Only existing drafts for closed periods can be approved'; end if;
 update public.rj515_reports set approved_at=now(),approved_by=auth.uid() where department_id=d and period=p and period_start=a returning * into r;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'department report approved',jsonb_build_object('period',p,'start',a));
 elsif action='reopen' then
 if r.approved_at is null then raise exception 'Report is not approved'; end if;
 update public.rj515_reports set approved_at=null,approved_by=null where department_id=d and period=p and period_start=a returning * into r;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'department report reopened',jsonb_build_object('period',p,'start',a));
 end if;
 return jsonb_build_object('payload',r.payload,'generated_at',r.generated_at,'approved_at',r.approved_at);
end $$;

create or replace function public.rj515_auto_reports()
returns integer language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare d uuid; p text; a date; n integer:=0;
begin
 for d in select x.id from public.departments x where x.verified and x.archived_at is null and public.rj_module(x.id,'reports') loop
 foreach p in array array['month','year'] loop
 if p='year' and extract(month from current_date)<>1 then continue; end if;
 a:=case when p='month' then (date_trunc('month',current_date)-interval '1 month')::date else make_date(extract(year from current_date)::integer-1,1,1) end;
 begin
 if exists(select 1 from public.rj515_reports x where x.department_id=d and x.period=p and x.period_start=a) then continue; end if;
 perform pg_advisory_xact_lock(hashtextextended(d::text||':'||p||':'||a::text,515));
 if not exists(select 1 from public.rj515_reports x where x.department_id=d and x.period=p and x.period_start=a) then
 insert into public.rj515_reports(department_id,period,period_start,payload) values(d,p,a,public.rj515_build(d,p,a)) on conflict do nothing;
 if found then n:=n+1; end if;
 end if;
 exception when others then raise warning 'RC515 draft generation failed for department %: %',d,sqlstate;
 end;
 end loop;
 end loop;
 return n;
end $$;
revoke all on function public.rj515_build(uuid,text,date),public.rj515_auto_reports(),public.rj515_report(uuid,text,date,text) from public,anon,authenticated;
grant execute on function public.rj515_report(uuid,text,date,text) to authenticated;
-- Daily safety retry; only absent previous-period drafts are generated, no phone pushes.
create extension if not exists pg_cron;
select cron.schedule('readyjake-reporting-515','15 12 * * *','select public.rj515_auto_reports()');
notify pgrst,'reload schema';
commit;
