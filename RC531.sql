-- RC531: direct member-record entry into existing training and attendance systems.
-- Requires RC530 and the existing core manual training/session RPCs.
begin;
set local lock_timeout='10s';

create or replace function public.rj531_access(d uuid,u uuid,k text,writing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and k in ('training','attendance','events') and exists(
 select 1 from public.departments a
 join public.memberships caller on caller.department_id=a.id and caller.user_id=auth.uid() and caller.status='active'
 join public.memberships target on target.department_id=a.id and target.user_id=u and target.status='active'
 where a.id=d and a.verified and a.archived_at is null
 and ((not writing and u=auth.uid()) or caller.role='admin' or exists(
 select 1 from public.rj_officer_permissions p where p.department_id=d and p.user_id=auth.uid() and p.permission=k)))
 and coalesce(public.rj_module(d,case when k='training' then 'training_records' when k='events' then 'training_calendar' else 'attendance' end),false)
$$;

create or replace function public.rj531_manual(d uuid,u uuid,t text,p text,dt date,m integer,notes text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare status_now text; record_id uuid;
begin
 -- Use the established RPC, preserving all training review and evidence policies.
 if public.rj531_access(d,u,'training',true) is distinct from true then raise exception 'Training officer required' using errcode='42501';end if;
 if t is null or char_length(btrim(t)) not between 1 and 160 or p is null or char_length(btrim(p)) not between 1 and 160
 or dt is null or dt>current_date or dt<'1900-01-01'::date or m is null or m not between 1 and 1440 or char_length(coalesce(notes,''))>4000 then raise exception 'Enter valid completed training details';end if;
 perform pg_advisory_xact_lock(hashtextextended('rj531-training:'||d::text||':'||u::text,0));
 if exists(select 1 from public.rj_manual_training x where x.department_id=d and x.user_id=u
 and x.completed_on=dt and lower(btrim(x.title))=lower(btrim(t)) and lower(btrim(x.provider))=lower(btrim(p)) and x.status<>'denied')
 then raise exception 'Matching manual training already recorded; review the existing record';end if;
 -- An existing hosted session should receive attendance, not a second manual record.
 if exists(select 1 from public.rj_training_events e where e.department_id=d and not e.cancelled
 and lower(btrim(e.title))=lower(btrim(t)) and (e.starts_at at time zone 'UTC')::date between dt-1 and dt+1)
 then raise exception 'A matching calendar training exists near this date. Use Add to existing event instead.';end if;
 perform public.rj_enter_manual(d=>d,people=>array[u],t=>btrim(t),p=>btrim(p),dt=>dt,m=>m,notes=>coalesce(notes,''),historical=>true);
 select x.id,x.status into record_id,status_now from public.rj_manual_training x where x.department_id=d and x.user_id=u
 and x.completed_on=dt and x.title=btrim(t) and x.provider=btrim(p) and x.minutes=m and x.status<>'denied'
 order by x.id limit 1;
 return jsonb_build_object('id',record_id,'status',coalesce(status_now,'submitted'));
end $$;

-- Atomic creation/reuse of attendance-only work sessions and meetings.
-- The existing create/back-attendance RPCs perform their own authorization.
create or replace function public.rj531_activity(d uuid,u uuid,k text,t text,dt timestamptz,m integer,notes text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ids uuid[]; sid uuid; existing_minutes integer;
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
  select x.minutes into existing_minutes from public.rj_sessions x where x.id=sid;
  if existing_minutes is distinct from m then raise exception 'Existing session has a different duration; choose the existing event instead';end if;
 else
  -- Avoid recreating calendar-based attendance using the legacy attendance ledger.
  if exists(select 1 from public.rj_calendar_events x where x.department_id=d and not x.cancelled and x.attendance_enabled
    and lower(btrim(x.title))=lower(btrim(t)) and x.starts_at=dt) then raise exception 'A matching calendar event exists; add attendance to that event';end if;
  perform public.rj_create_session(d=>d,k=>k,t=>btrim(t),dt=>dt,m=>m,n=>coalesce(notes,''));
  select array_agg(x.id) into ids from public.rj_sessions x where x.department_id=d and not x.cancelled
   and x.kind=k and x.title=btrim(t) and x.starts_at=dt and x.minutes=m;
  if coalesce(cardinality(ids),0)<>1 then raise exception 'Could not identify the created session; no attendance was saved';end if;
  sid:=ids[1];
 end if;
 if exists(select 1 from public.rj_session_attendance x where x.session_id=sid and x.user_id=u) then
  return jsonb_build_object('id',sid,'status','already recorded');
 end if;
 perform public.rj_back_attendance(e=>sid,people=>array[u]);
 if not exists(select 1 from public.rj_session_attendance x where x.session_id=sid and x.user_id=u) then
  raise exception 'Attendance was not recorded; no new session was retained';
 end if;
 return jsonb_build_object('id',sid,'status','recorded');
end $$;

-- Attach an individual to an existing event without overwriting recorded attendance.
create or replace function public.rj531_existing(d uuid,u uuid,k text,s uuid,m integer)
returns text language plpgsql security definer set search_path='' as $$
begin
 if k not in ('training','session','calendar') or k is null then raise exception 'Unknown event type';end if;
 if public.rj531_access(d,u,case when k='session' then 'attendance' when k='calendar' then 'events' else 'training' end,true) is distinct from true then raise exception 'Event officer required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('rj531-existing:'||d::text||':'||s::text,0));
 if k='training' then
  perform 1 from public.rj_training_events e where e.id=s and e.department_id=d and not e.cancelled and e.starts_at<=now() for update;
  if not found then raise exception 'Completed training unavailable';end if;
  if exists(select 1 from public.rj_training_records x where x.event_id=s and x.user_id=u) then return 'already verified';end if;
  if m is null or m not between 1 and 1440 then raise exception 'Enter actual training duration';end if;
  if u=auth.uid() then raise exception 'Existing hosted training requires independent verification; use another training officer';end if;
  if exists(select 1 from public.rj_manual_training x join public.rj_training_events e on e.id=s
   where x.department_id=d and x.user_id=u and x.status<>'denied' and lower(btrim(x.title))=lower(btrim(e.title))
   and x.completed_on between (e.starts_at at time zone 'UTC')::date-1 and (e.starts_at at time zone 'UTC')::date+1)
  then raise exception 'Matching manual training exists near this date; review it before adding calendar attendance';end if;
  perform public.rj_verify_training(e=>s,u=>u,m=>m);
  if not exists(select 1 from public.rj_training_records x where x.event_id=s and x.user_id=u) then raise exception 'Training verification not recorded';end if;
  return 'verified';
 elsif k='session' then
  perform 1 from public.rj_sessions e where e.id=s and e.department_id=d and not e.cancelled and e.starts_at<=now() for update;
  if not found then raise exception 'Completed session unavailable';end if;
  if exists(select 1 from public.rj_session_attendance x where x.session_id=s and x.user_id=u) then return 'already recorded';end if;
  perform public.rj_back_attendance(e=>s,people=>array[u]);
  if not exists(select 1 from public.rj_session_attendance x where x.session_id=s and x.user_id=u) then raise exception 'Attendance not recorded';end if;
  return 'recorded';
 else
  perform 1 from public.rj_calendar_events e where e.id=s and e.department_id=d and not e.cancelled and e.attendance_enabled and e.starts_at<=now() for update;
  if not found then raise exception 'Completed calendar event unavailable';end if;
  if exists(select 1 from public.rj_calendar_attendance x where x.event_id=s and x.user_id=u) then return 'already recorded';end if;
  perform public.rj_calendar_back(e=>s,people=>array[u]);
  if not exists(select 1 from public.rj_calendar_attendance x where x.event_id=s and x.user_id=u) then raise exception 'Calendar attendance not recorded';end if;
  return 'recorded';
 end if;
end $$;

-- History for the selected member. Each ledger uses its own module/permission.
create or replace function public.rj531_history(d uuid,u uuid,y integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare training_ok boolean:=public.rj531_access(d,u,'training',false);
 activity_ok boolean:=public.rj531_access(d,u,'attendance',false);
 event_ok boolean:=public.rj531_access(d,u,'events',false);
begin
 if not (coalesce(training_ok,false) or coalesce(activity_ok,false) or coalesce(event_ok,false)) then raise exception 'Member history unavailable' using errcode='42501';end if;
 if y is null or y not between 1900 and 2100 then raise exception 'Invalid year';end if;
 return coalesce((select jsonb_agg(to_jsonb(z) order by z.day desc,z.title) from (
 select 'manual'::text as kind,x.id as source_id,x.title::text as title,x.provider::text as category,x.completed_on::date as day,x.minutes::integer as minutes,x.status::text as status,coalesce(x.description,'')::text as description
 from public.rj_manual_training x where training_ok and x.department_id=d and x.user_id=u and extract(year from x.completed_on)=y
 union all
 select 'training',e.id,e.title::text,'Hosted training',(e.starts_at at time zone 'UTC')::date,r.minutes::integer,'verified',coalesce(e.description,'')::text
 from public.rj_training_events e join public.rj_training_records r on r.event_id=e.id where training_ok and e.department_id=d and r.user_id=u and not e.cancelled and extract(year from e.starts_at at time zone 'UTC')=y
 union all
 select 'session',s.id,s.title::text,case when s.kind='meeting' then 'Meeting' else 'Work session' end,(s.starts_at at time zone 'UTC')::date,s.minutes::integer,'recorded',coalesce(s.description,'')::text
 from public.rj_sessions s join public.rj_session_attendance x on x.session_id=s.id where activity_ok and s.department_id=d and x.user_id=u and not s.cancelled and extract(year from s.starts_at at time zone 'UTC')=y
 union all
 select 'calendar',c.id,c.title::text,c.category::text,(c.starts_at at time zone 'UTC')::date,c.minutes::integer,'recorded',''::text
 from public.rj_calendar_events c join public.rj_calendar_attendance x on x.event_id=c.id
 where event_ok and c.department_id=d and x.user_id=u and not c.cancelled and c.attendance_enabled and extract(year from c.starts_at at time zone 'UTC')=y
 -- Do not expose restricted calendar event titles to other officers via this history.
 and (c.audience='all' or u=auth.uid())
 ) z),'[]'::jsonb);
end $$;

-- Read-only access helper is callable but only evaluates the signed-in user.
revoke all on function public.rj531_access(uuid,uuid,text,boolean),public.rj531_manual(uuid,uuid,text,text,date,integer,text),public.rj531_activity(uuid,uuid,text,text,timestamptz,integer,text),public.rj531_existing(uuid,uuid,text,uuid,integer),public.rj531_history(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.rj531_access(uuid,uuid,text,boolean),public.rj531_manual(uuid,uuid,text,text,date,integer,text),public.rj531_activity(uuid,uuid,text,text,timestamptz,integer,text),public.rj531_existing(uuid,uuid,text,uuid,integer),public.rj531_history(uuid,uuid,integer) to authenticated;
notify pgrst,'reload schema';
commit;
select to_regprocedure('public.rj531_manual(uuid,uuid,text,text,date,integer,text)') is not null as member_training_ready,
 to_regprocedure('public.rj531_activity(uuid,uuid,text,text,timestamp with time zone,integer,text)') is not null as member_activity_ready,
 to_regprocedure('public.rj531_history(uuid,uuid,integer)') is not null as member_history_ready;
