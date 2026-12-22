-- RC537: one work session/meeting event, individual participation durations.
begin;
set local lock_timeout='10s';
alter table public.rj_session_attendance add column if not exists actual_minutes integer check (actual_minutes between 1 and 1440);
alter table public.rj_calendar_attendance add column if not exists actual_minutes integer check (actual_minutes between 1 and 1440);

-- A private helper; only department-wide completed meetings/work sessions can be merged.
create or replace function public.rj537_event(d uuid,k text,s uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(z) from (
  select x.id,x.title,x.kind::text as kind,x.starts_at,x.minutes
  from public.rj_sessions x
  where k='session' and x.id=s and x.department_id=d and not x.cancelled and x.kind::text in ('work','meeting')
  union all
  select x.id,x.title,case when lower(x.category::text)='work session' then 'work' else 'meeting' end,x.starts_at,x.minutes
  from public.rj_calendar_events x
  where k='calendar' and x.id=s and x.department_id=d and not x.cancelled and x.attendance_enabled and x.audience='all'
   and lower(x.category::text) in ('work session','department meeting')
 ) z
$$;
revoke all on function public.rj537_event(uuid,text,uuid) from public,anon,authenticated;

-- Record or adjust actual participation, independently of shared event duration.
create or replace function public.rj537_time(d uuid,u uuid,k text,s uuid,m integer)
returns text language plpgsql security definer set search_path='' as $$
declare before_row jsonb; ev jsonb; answer text; n integer;
begin
 if k is null or k not in ('session','calendar') or s is null or m is null or m not between 1 and 1440
   or public.rj531_access(d,u,case when k='session' then 'attendance' else 'events' end,true) is distinct from true
 then raise exception 'Authorized attendance officer and valid participation duration required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('rj531-existing:'||d::text||':'||s::text,0));
 if k='session' then
  select jsonb_build_object('minutes',x.minutes,'starts_at',x.starts_at) into ev from public.rj_sessions x
  where x.id=s and x.department_id=d and not x.cancelled and x.kind::text in ('work','meeting') for update;
  select to_jsonb(x) into before_row from public.rj_session_attendance x where x.session_id=s and x.user_id=u;
 else
  select jsonb_build_object('minutes',x.minutes,'starts_at',x.starts_at) into ev from public.rj_calendar_events x
  where x.id=s and x.department_id=d and not x.cancelled and x.attendance_enabled
   and (x.audience='all' or u=auth.uid()) and lower(x.category::text) in ('work session','department meeting') for update;
  select to_jsonb(x) into before_row from public.rj_calendar_attendance x where x.event_id=s and x.user_id=u;
 end if;
 if ev is null or (ev->>'starts_at')::timestamptz>now() then raise exception 'Completed meeting or work session unavailable';end if;
 answer:=public.rj531_existing(d,u,k,s,null);
 if k='session' then
  update public.rj_session_attendance x set actual_minutes=m where x.session_id=s and x.user_id=u;
 else
  update public.rj_calendar_attendance x set actual_minutes=m where x.event_id=s and x.user_id=u;
 end if;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'Individual attendance update not confirmed';end if;
 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'activity duration recorded',jsonb_build_object('kind',k,'event',s,'member',u,
 'previous_record',before_row,'minutes',m));
 return answer;
end $$;
revoke all on function public.rj537_time(uuid,uuid,text,uuid,integer) from public,anon,authenticated;
grant execute on function public.rj537_time(uuid,uuid,text,uuid,integer) to authenticated;

-- List eligible historical events for officer-controlled duplicate reconciliation.
create or replace function public.rj537_merge_list(d uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare legacy boolean:=public.rj531_access(d,auth.uid(),'attendance',true);
 general boolean:=public.rj531_access(d,auth.uid(),'events',true);
begin
 if not (coalesce(legacy,false) or coalesce(general,false)) then raise exception 'Officer permission required' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(z) order by z.starts_at desc,z.title) from (
 select 'session'::text ledger,s.id,s.title,s.kind::text kind,s.starts_at,s.minutes,
  (select count(distinct a.user_id) from public.rj_session_attendance a where a.session_id=s.id) attendees
 from public.rj_sessions s where legacy and s.department_id=d and not s.cancelled and s.kind::text in ('work','meeting')
 and s.starts_at+make_interval(mins=>s.minutes+30)<now()
 union all
 select 'calendar',e.id,e.title,case when lower(e.category::text)='work session' then 'work' else 'meeting' end,e.starts_at,e.minutes,
  (select count(distinct a.user_id) from public.rj_calendar_attendance a where a.event_id=e.id)
 from public.rj_calendar_events e where general and e.department_id=d and not e.cancelled and e.attendance_enabled and e.audience='all'
 and lower(e.category::text) in ('work session','department meeting') and e.starts_at+make_interval(mins=>e.minutes+30)<now()
 ) z),'[]'::jsonb);
end $$;
revoke all on function public.rj537_merge_list(uuid) from public,anon,authenticated;
grant execute on function public.rj537_merge_list(uuid) to authenticated;

-- Merge one explicitly selected duplicate into the canonical event.
-- Existing source rows are retained under a cancelled event for audit; nobody is deleted.
create or replace function public.rj537_merge(d uuid,keep_kind text,keep_id uuid,drop_kind text,drop_id uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare keep_ev jsonb; drop_ev jsonb; r record; prior integer; actual integer; n integer:=0; changed integer;
begin
 if keep_kind is null or drop_kind is null or keep_kind not in ('session','calendar') or drop_kind not in ('session','calendar')
 or keep_id is null or drop_id is null or keep_id=drop_id
 or public.rj531_access(d,auth.uid(),case when keep_kind='session' then 'attendance' else 'events' end,true) is distinct from true
 or public.rj531_access(d,auth.uid(),case when drop_kind='session' then 'attendance' else 'events' end,true) is distinct from true
 then raise exception 'Officer permission for both distinct events required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('rj531-activity:'||d::text,0));
 perform pg_advisory_xact_lock(hashtextextended('rj531-existing:'||d::text||':'||least(keep_id,drop_id)::text,0));
 perform pg_advisory_xact_lock(hashtextextended('rj531-existing:'||d::text||':'||greatest(keep_id,drop_id)::text,0));
 perform 1 from public.rj_sessions s where s.department_id=d and s.id in (keep_id,drop_id) order by s.id for update;
 perform 1 from public.rj_calendar_events e where e.department_id=d and e.id in (keep_id,drop_id) order by e.id for update;
 keep_ev:=public.rj537_event(d,keep_kind,keep_id);drop_ev:=public.rj537_event(d,drop_kind,drop_id);
 if keep_ev is null or drop_ev is null or keep_ev->>'kind' is distinct from drop_ev->>'kind'
 or (keep_ev->>'starts_at')::timestamptz+make_interval(mins=>(keep_ev->>'minutes')::integer+30)>=now()
 or (drop_ev->>'starts_at')::timestamptz+make_interval(mins=>(drop_ev->>'minutes')::integer+30)>=now()
 or abs(extract(epoch from ((keep_ev->>'starts_at')::timestamptz-(drop_ev->>'starts_at')::timestamptz)))>=86400
 then raise exception 'Select two completed events of the same type within 24 hours';end if;
 for r in
  select a.user_id,coalesce(a.actual_minutes,(drop_ev->>'minutes')::integer) credited
  from public.rj_session_attendance a where drop_kind='session' and a.session_id=drop_id
  union all
  select a.user_id,coalesce(a.actual_minutes,(drop_ev->>'minutes')::integer)
  from public.rj_calendar_attendance a where drop_kind='calendar' and a.event_id=drop_id
 loop
  prior:=null;
  if keep_kind='session' then
   select coalesce(a.actual_minutes,(keep_ev->>'minutes')::integer) into prior from public.rj_session_attendance a where a.session_id=keep_id and a.user_id=r.user_id;
  else
   select coalesce(a.actual_minutes,(keep_ev->>'minutes')::integer) into prior from public.rj_calendar_attendance a where a.event_id=keep_id and a.user_id=r.user_id;
  end if;
  actual:=greatest(coalesce(prior,0),r.credited);
  -- Use established attendance authorization and back-entry. Any failed attendee aborts the transaction.
  perform public.rj537_time(d,r.user_id,keep_kind,keep_id,actual);
  n:=n+1;
 end loop;
 if drop_kind='session' then
  update public.rj_sessions set cancelled=true where id=drop_id and department_id=d and not cancelled;
 else
  update public.rj_calendar_events set cancelled=true where id=drop_id and department_id=d and not cancelled;
 end if;
 get diagnostics changed=row_count;
 if changed<>1 then raise exception 'Duplicate no longer available; no merge performed';end if;
 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'duplicate activity merged',jsonb_build_object('kept_ledger',keep_kind,'kept',keep_ev,
 'duplicate_ledger',drop_kind,'duplicate',drop_ev,'attendance_rows_processed',n,'overlap_rule','longest duration'));
 return n;
end $$;
revoke all on function public.rj537_merge(uuid,text,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.rj537_merge(uuid,text,uuid,text,uuid) to authenticated;

create or replace function public.rj531_activity(d uuid,u uuid,k text,t text,dt timestamptz,m integer,notes text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ids uuid[]; sid uuid;
begin
 if public.rj531_access(d,u,'attendance',true) is distinct from true then raise exception 'Attendance officer required' using errcode='42501';end if;
 if k is null or k not in ('meeting','work') or t is null or char_length(btrim(t)) not between 1 and 160
 or dt is null or dt>now() or dt<'1900-01-01'::timestamptz or m is null or m not between 1 and 1440
 or char_length(coalesce(notes,''))>4000 then raise exception 'Enter valid completed activity details';end if;
 perform pg_advisory_xact_lock(hashtextextended('rj531-activity:'||d::text,0));
 select array_agg(x.id) into ids from public.rj_sessions x where x.department_id=d and not x.cancelled
 and x.kind=k and lower(btrim(x.title))=lower(btrim(t)) and x.starts_at=dt;
 if coalesce(cardinality(ids),0)>1 then raise exception 'Multiple matching sessions exist; choose the existing event';end if;
 if cardinality(ids)=1 then
  sid:=ids[1];
  -- The event is shared; m is this attendee’s actual time, not an event identity.
 else
  -- Avoid recreating calendar-based attendance using the legacy attendance ledger.
  if exists(select 1 from public.rj_sessions x where x.department_id=d and not x.cancelled and x.kind=k
    and abs(extract(epoch from (x.starts_at-dt)))<43200)
   or exists(select 1 from public.rj_calendar_events x where x.department_id=d and not x.cancelled and x.attendance_enabled and x.audience='all'
    and lower(x.category::text)=case when k='work' then 'work session' else 'department meeting' end
    and abs(extract(epoch from (x.starts_at-dt)))<43200)
  then raise exception 'A nearby meeting/work session already exists. Use Add to existing event to record your individual time. Schedule a genuinely separate event from Calendar first.';end if;
  perform public.rj_create_session(d=>d,k=>k,t=>btrim(t),dt=>dt,m=>m,n=>coalesce(notes,''));
  select array_agg(x.id) into ids from public.rj_sessions x where x.department_id=d and not x.cancelled
   and x.kind=k and x.title=btrim(t) and x.starts_at=dt and x.minutes=m;
  if coalesce(cardinality(ids),0)<>1 then raise exception 'Could not identify the created session; no attendance was saved';end if;
  sid:=ids[1];
 end if;
 perform public.rj537_time(d,u,'session',sid,m);
 return jsonb_build_object('id',sid,'status','recorded');
end $$;

create or replace function public.rj531_history(d uuid,u uuid,y integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare training_ok boolean:=public.rj531_access(d,u,'training',false);
 activity_ok boolean:=public.rj531_access(d,u,'attendance',false);
 event_ok boolean:=public.rj531_access(d,u,'events',false);
begin
 if not (coalesce(training_ok,false) or coalesce(activity_ok,false) or coalesce(event_ok,false)) then raise exception 'Member history unavailable' using errcode='42501';end if;
 if y is null or y not between 1900 and 2100 then raise exception 'Invalid year';end if;
 return coalesce((select jsonb_agg(to_jsonb(z) order by z.day desc,z.title) from (
 select 'manual'::text as kind,x.id as source_id,x.title::text as title,x.provider::text as category,x.completed_on::date as day,x.minutes::integer as minutes,case when x.status='denied' and x.review_note like 'Reclassified as %' then 'reclassified' else x.status::text end as status,coalesce(x.description,'')::text as description
 from public.rj_manual_training x where training_ok and x.department_id=d and x.user_id=u and extract(year from x.completed_on)=y
 and not (x.status='denied' and coalesce(x.review_note,'') like 'Voided (RC533):%')
 union all
 select 'training',e.id,e.title::text,'Hosted training',(e.starts_at at time zone 'UTC')::date,r.minutes::integer,'verified',coalesce(e.description,'')::text
 from public.rj_training_events e join public.rj_training_records r on r.event_id=e.id where training_ok and e.department_id=d and r.user_id=u and not e.cancelled and extract(year from e.starts_at at time zone 'UTC')=y
 union all
 select 'session',s.id,s.title::text,case when s.kind='meeting' then 'Meeting' else 'Work session' end,(s.starts_at at time zone 'UTC')::date,coalesce(x.actual_minutes,s.minutes)::integer,'recorded',coalesce(s.description,'')::text
 from public.rj_sessions s join public.rj_session_attendance x on x.session_id=s.id where activity_ok and s.department_id=d and x.user_id=u and not s.cancelled and extract(year from s.starts_at at time zone 'UTC')=y
 union all
 select 'calendar',c.id,c.title::text,c.category::text,(c.starts_at at time zone 'UTC')::date,coalesce(x.actual_minutes,c.minutes)::integer,'recorded',''::text
 from public.rj_calendar_events c join public.rj_calendar_attendance x on x.event_id=c.id
 where event_ok and c.department_id=d and x.user_id=u and not c.cancelled and c.attendance_enabled and extract(year from c.starts_at at time zone 'UTC')=y
 -- Do not expose restricted calendar event titles to other officers via this history.
 and (c.audience='all' or u=auth.uid())
 ) z),'[]'::jsonb);
end $$;

create or replace function public.rj534_remove_entry(d uuid,u uuid,k text,s uuid,expected_status text,expected_minutes integer,reason text)
returns void language plpgsql security definer set search_path='' as $$
declare a public.rj_manual_training%rowtype; session_row public.rj_sessions%rowtype;
 cal public.rj_calendar_events%rowtype; previous_record jsonb; prior_allocation jsonb; n integer;
begin
 if s is null or public.rj534_can_remove(d,u,k) is distinct from true then
  raise exception 'Authorized officer required; independent review required for own entry' using errcode='42501';
 end if;
 if reason is null or length(btrim(reason)) not between 1 and 500 then raise exception 'Enter a correction reason (1–500 characters)';end if;

 if k='training' or (k='manual' and expected_status is distinct from 'reclassified') then
  perform public.rj533_void_training(d,u,k,s,expected_status,expected_minutes,reason);
  return;
 elsif k='manual' then
  -- A previously converted manual record is already non-creditable. Removing
  -- this history item hides only the original source, not the separate work session.
  perform pg_advisory_xact_lock(hashtextextended('rj530:'||d::text,0));
  select * into a from public.rj_manual_training where id=s and department_id=d and user_id=u for update;
  if not found or a.status<>'denied' or coalesce(a.review_note,'') not like 'Reclassified as %'
   or a.minutes is distinct from expected_minutes then
   raise exception 'Reclassified record changed or unavailable. Refresh history.';
  end if;
  previous_record:=to_jsonb(a);
  update public.rj_manual_training set reviewed_by=auth.uid(),reviewed_at=clock_timestamp(),
   review_note=left('Voided (RC533): '||btrim(reason)||' | Previous: '||coalesce(a.review_note,''),1000) where id=s;
  delete from public.rj_training_evolution_allocations t
   where t.department_id=d and t.user_id=u and t.source_id=s and t.kind='manual'
   returning to_jsonb(t) into prior_allocation;
 elsif k='session' then
  perform pg_advisory_xact_lock(hashtextextended('rj531-existing:'||d::text||':'||s::text,0));
  select * into session_row from public.rj_sessions where id=s and department_id=d and not cancelled for update;
  if not found or expected_status is distinct from 'recorded'
   or coalesce((select t.actual_minutes from public.rj_session_attendance t where t.session_id=s and t.user_id=u),session_row.minutes) is distinct from expected_minutes then
   raise exception 'Work session / meeting changed or unavailable. Refresh history.';
  end if;
  delete from public.rj_session_attendance t where t.session_id=s and t.user_id=u
   returning to_jsonb(t) into previous_record;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Attendance already removed or unavailable. Refresh history.';end if;
 elsif k='calendar' then
  perform pg_advisory_xact_lock(hashtextextended('rj531-existing:'||d::text||':'||s::text,0));
  select * into cal from public.rj_calendar_events e where e.id=s and e.department_id=d and not e.cancelled
   and e.attendance_enabled and (e.audience='all' or u=auth.uid()) for update;
  if not found or expected_status is distinct from 'recorded' or coalesce((select t.actual_minutes from public.rj_calendar_attendance t where t.event_id=s and t.user_id=u),cal.minutes) is distinct from expected_minutes then
   raise exception 'Calendar attendance changed or unavailable. Refresh history.';
  end if;
  delete from public.rj_calendar_attendance t where t.event_id=s and t.user_id=u
   returning to_jsonb(t) into previous_record;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Attendance already removed or unavailable. Refresh history.';end if;
 else raise exception 'Unknown activity type';
 end if;

 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'incorrect member activity removed',jsonb_build_object(
  'source_kind',k,'source_id',s,'member_id',u,'reason',btrim(reason),
  'previous_record',previous_record,'previous_evolutions',prior_allocation,'self_review',u=auth.uid()));
end $$;


-- Quick Look retains unique event counts and exposes actual individual participation minutes.
create or replace function public.rj537_quicklook(d uuid,u uuid,from_day date,to_day date)
returns jsonb language plpgsql stable security definer set search_path='' set timezone='UTC' as $$
declare base jsonb; totals jsonb; a timestamptz; b timestamptz;
begin
 base:=public.rj536_quicklook(d,u,from_day,to_day);
 if jsonb_typeof(base->'sessions') is distinct from 'object' then return base;end if;
 a:=from_day::timestamp at time zone 'UTC'; b:=(to_day+1)::timestamp at time zone 'UTC';
 with logged as (
  select s.kind::text kind,coalesce(r.actual_minutes,s.minutes) minutes
  from public.rj_sessions s join public.rj_session_attendance r on r.session_id=s.id and r.user_id=u
  where public.rj_module(d,'attendance') and s.department_id=d and not s.cancelled
   and s.starts_at>=a and s.starts_at<b and s.starts_at<=now() and s.kind::text in ('work','meeting')
  union all
  select case when lower(e.category::text)='work session' then 'work' else 'meeting' end,coalesce(r.actual_minutes,e.minutes)
  from public.rj_calendar_events e join public.rj_calendar_attendance r on r.event_id=e.id and r.user_id=u
  where public.rj_module(d,'training_calendar') and e.department_id=d and not e.cancelled and e.attendance_enabled and e.audience='all'
   and e.starts_at>=a and e.starts_at<b and e.starts_at<=now() and lower(e.category::text) in ('work session','department meeting')
 )
 select jsonb_build_object('work_minutes',coalesce(sum(minutes) filter(where kind='work'),0),
 'meeting_minutes',coalesce(sum(minutes) filter(where kind='meeting'),0)) into totals from logged;
 return jsonb_set(base,'{sessions}',(base->'sessions')||totals,true);
end $$;
revoke all on function public.rj537_quicklook(uuid,uuid,date,date) from public,anon,authenticated;
grant execute on function public.rj537_quicklook(uuid,uuid,date,date) to authenticated;


-- Atomically record multiple attendees with independent actual durations.
create or replace function public.rj537_batch_time(d uuid,k text,s uuid,people jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare x jsonb; n integer:=0;
begin
 if jsonb_typeof(people) is distinct from 'array' then raise exception 'Select attendees';end if;
 if jsonb_array_length(people) not between 1 and 250
 or jsonb_array_length(people)<>(select count(distinct (v->>'user_id')::uuid) from jsonb_array_elements(people) v)
 then raise exception 'Select distinct attendees';end if;
 for x in select value from jsonb_array_elements(people) order by value->>'user_id' loop
  perform public.rj537_time(d,(x->>'user_id')::uuid,k,s,(x->>'minutes')::integer);
  n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function public.rj537_batch_time(uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.rj537_batch_time(uuid,text,uuid,jsonb) to authenticated;

notify pgrst,'reload schema';
commit;
select 'RC537 installed' as status;
