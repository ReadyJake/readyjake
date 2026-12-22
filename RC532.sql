-- RC532: account-scoped training self-review, bulk activity entry and reclassification.
-- Requires RC529c and core ReadyJake schema. Includes idempotent RC530/531 repairs.
begin;
set local lock_timeout='10s';


set local lock_timeout='10s';
create table if not exists public.rj_training_evolution_allocations(
 kind text not null check(kind in ('event','manual')),
 source_id uuid not null,
 user_id uuid not null references public.profiles(id) on delete cascade,
 department_id uuid not null references public.departments(id) on delete cascade,
 evolutions jsonb not null default '[]'::jsonb check(jsonb_typeof(evolutions)='array'),
 revision integer not null default 1 check(revision>0),
 updated_by uuid not null,
 updated_at timestamptz not null default now(),
 primary key(kind,source_id,user_id)
);
alter table public.rj_training_evolution_allocations enable row level security;
revoke all on public.rj_training_evolution_allocations from public,anon,authenticated;

create or replace function public.rj530_officer(d uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
 select 1 from public.departments a join public.memberships m
 on m.department_id=a.id and m.user_id=auth.uid() and m.status='active'
 where a.id=d and a.verified and a.archived_at is null
 and (m.role='admin' or exists(select 1 from public.rj_officer_permissions p
 where p.department_id=d and p.user_id=auth.uid() and p.permission='training')))
 and coalesce(public.rj_module(d,'training_records'),false)
$$;

-- Internal canonical source: only existing, credited general training.
-- Hosted records use event/member identity; independent records use their own ID.
create or replace function public.rj530_sources(d uuid)
returns table(kind text,source_id uuid,user_id uuid,department_id uuid,title text,provider text,completed_on date,minutes integer)
language sql stable security definer set search_path='' as $$
 select 'event'::text,e.id,r.user_id,e.department_id,e.title::text,a.name::text,
 (e.starts_at at time zone 'UTC')::date,r.minutes::integer
 from public.rj_training_events e join public.rj_training_records r on r.event_id=e.id
 join public.departments a on a.id=e.department_id
 where (d is null or e.department_id=d) and not e.cancelled and e.starts_at<=now()
 union all
 select 'manual'::text,m.id,m.user_id,m.department_id,m.title::text,m.provider::text,
 m.completed_on::date,m.minutes::integer
 from public.rj_manual_training m where (d is null or m.department_id=d) and m.status='verified'
$$;

create or replace function public.rj530_sessions(d uuid,y integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.rj530_officer(d) is distinct from true then raise exception 'Training officer required' using errcode='42501';end if;
 if y is null or y not between 1900 and 2100 then raise exception 'Invalid year';end if;
 return coalesce((select jsonb_agg(to_jsonb(s) order by s.completed_on desc,s.title,s.kind) from (
 select kind,coalesce(case when kind='event' then source_id else null end,(array_agg(source_id order by source_id))[1]) as source_id,
 title,provider,completed_on,count(*) as attendance_count,max(minutes) as max_minutes
 from public.rj530_sources(d) where extract(year from completed_on)=y
 group by kind,case when kind='event' then source_id else null end, title,provider,completed_on
 ) s),'[]'::jsonb);
end $$;

create or replace function public.rj530_load(d uuid,k text,s uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare anchor record;
begin
 if public.rj530_officer(d) is distinct from true then raise exception 'Training officer required' using errcode='42501';end if;
 select * into anchor from public.rj530_sources(d) x where x.kind=k and x.source_id=s limit 1;
 if not found then raise exception 'Verified training session not found';end if;
 return jsonb_build_object('title',anchor.title,'provider',anchor.provider,'completed_on',anchor.completed_on,'kind',k,'rows',
 coalesce((select jsonb_agg(jsonb_build_object('source_id',x.source_id,'user_id',x.user_id,'name',coalesce(p.display_name,'Former member'),
 'minutes',x.minutes,'editable',x.user_id<>auth.uid() or public.rj529a_self_review(d) or public.rj532_self_training(d),
 'revision',coalesce(t.revision,0),'evolutions',coalesce(t.evolutions,'[]'::jsonb))
 order by p.display_name,x.source_id,x.user_id)
 from public.rj530_sources(d) x join public.profiles p on p.id=x.user_id
 left join public.rj_training_evolution_allocations t on t.kind=x.kind and t.source_id=x.source_id and t.user_id=x.user_id and t.department_id=d
 where x.kind=k and ((k='event' and x.source_id=s) or (k='manual' and x.title=anchor.title and x.provider is not distinct from anchor.provider and x.completed_on=anchor.completed_on))
 ),'[]'::jsonb));
end $$;

create or replace function public.rj530_save(d uuid,k text,s uuid,changes jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare snapshot jsonb; item jsonb; parent jsonb; ev jsonb; sid uuid; uid uuid; rev integer; total integer; n integer:=0;
 old public.rj_training_evolution_allocations%rowtype;
begin
 if public.rj530_officer(d) is distinct from true then raise exception 'Training officer required' using errcode='42501';end if;
 if changes is null or jsonb_typeof(changes)<>'array' or jsonb_array_length(changes) not between 1 and 500 then raise exception 'Invalid attendance changes';end if;
 -- Serialize all evolution edits in this department, including manual groups whose anchor can change.
 perform pg_advisory_xact_lock(hashtextextended('rj530:'||d::text,0));
 snapshot:=public.rj530_load(d,k,s);
 if (select count(*) from jsonb_array_elements(changes)) <>
    (select count(distinct (a->>'source_id',a->>'user_id')) from jsonb_array_elements(changes) a)
 then raise exception 'Duplicate attendance record';end if;
 for item in select value from jsonb_array_elements(changes) loop
  sid:=(item->>'source_id')::uuid;uid:=(item->>'user_id')::uuid;rev:=(item->>'expected')::integer;
  select value into parent from jsonb_array_elements(snapshot->'rows') where value->>'source_id'=sid::text and value->>'user_id'=uid::text;
  if not found or (parent->>'editable')::boolean is distinct from true then raise exception 'Attendance record unavailable or independent review required' using errcode='42501';end if;
  if rev is distinct from (parent->>'revision')::integer then raise exception 'Record changed; reopen before saving';end if;
  if jsonb_typeof(item->'evolutions') is distinct from 'array' or jsonb_array_length(item->'evolutions')>50 then raise exception 'Invalid evolution list';end if;
  total:=0;
  for ev in select value from jsonb_array_elements(item->'evolutions') loop
   if jsonb_typeof(ev) is distinct from 'object' or jsonb_typeof(ev->'title') is distinct from 'string'
    or char_length(btrim(ev->>'title')) not between 1 and 160
    or coalesce(ev->>'category','') not in ('Fire','EMS','Rescue','Safety','Equipment','Administration','Other')
    or jsonb_typeof(ev->'minutes') is distinct from 'number' or (ev->>'minutes') !~ '^[0-9]{1,4}$'
    or (ev->>'minutes')::integer not between 1 and 1440
    or jsonb_typeof(ev->'instructor') is distinct from 'string' or char_length(ev->>'instructor')>160
    or jsonb_typeof(ev->'objectives') is distinct from 'string' or char_length(ev->>'objectives')>2000
    or jsonb_typeof(ev->'equipment') is distinct from 'string' or char_length(ev->>'equipment')>250
    or (ev-array['title','category','minutes','instructor','objectives','equipment']) <> '{}'::jsonb
   then raise exception 'Invalid evolution details';end if;
   total:=total+(ev->>'minutes')::integer;
  end loop;
  -- Lock the actual source record to prevent a concurrent attendance correction during save.
  if k='event' then
   perform 1 from public.rj_training_events e where e.id=sid and e.department_id=d and not e.cancelled and e.starts_at<=now() for share;
   if not found then raise exception 'Training no longer available';end if;
   select r.minutes into n from public.rj_training_records r where r.event_id=sid and r.user_id=uid for share;
  else
   select m.minutes into n from public.rj_manual_training m where m.id=sid and m.department_id=d and m.user_id=uid and m.status='verified' for share;
  end if;
  if not found or n is null or total>n then raise exception 'Evolution minutes exceed verified attendance; correct attendance or reduce allocation';end if;
  select * into old from public.rj_training_evolution_allocations t where t.kind=k and t.source_id=sid and t.user_id=uid for update;
  if found and (old.department_id<>d or old.revision<>rev) then raise exception 'Record changed; reopen before saving';end if;
  if not found and rev<>0 then raise exception 'Record changed; reopen before saving';end if;
  insert into public.rj_training_evolution_allocations(kind,source_id,user_id,department_id,evolutions,updated_by)
  values(k,sid,uid,d,item->'evolutions',auth.uid())
  on conflict(kind,source_id,user_id) do update set evolutions=excluded.evolutions,revision=public.rj_training_evolution_allocations.revision+1,updated_by=excluded.updated_by,updated_at=clock_timestamp();
  insert into public.audit_log(department_id,actor,action,detail)
  values(d,auth.uid(),'training evolution allocation updated',jsonb_build_object('kind',k,'source_id',sid,'member_id',uid,'old_evolutions',coalesce(old.evolutions,'[]'::jsonb),'evolutions',item->'evolutions','self_review',uid=auth.uid()));
 end loop;
 return jsonb_array_length(changes);
end $$;

-- Individual history: own verified records across departments or officer-selected
-- records from the hosting department. Do not expose other attendees' identities.
create or replace function public.rj530_report(d uuid,u uuid,y integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or u is null or (u<>auth.uid() and public.rj530_officer(d) is distinct from true) then
 raise exception 'Training record access denied' using errcode='42501';end if;
 if y is null or y not between 1900 and 2100 then raise exception 'Invalid year';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('kind',x.kind,'source_id',x.source_id,'title',x.title,'provider',x.provider,'completed_on',x.completed_on,
 'minutes',x.minutes,'evolutions',t.evolutions,'allocation_valid',coalesce((select sum((e->>'minutes')::integer) from jsonb_array_elements(t.evolutions) e),0)<=x.minutes)
 order by x.completed_on desc,x.title)
 from public.rj530_sources(d) x join public.rj_training_evolution_allocations t on t.kind=x.kind and t.source_id=x.source_id and t.user_id=x.user_id and t.department_id=x.department_id
 where x.user_id=u and extract(year from x.completed_on)=y and jsonb_array_length(t.evolutions)>0),'[]'::jsonb);
end $$;
revoke all on function public.rj530_officer(uuid),public.rj530_sources(uuid),public.rj530_sessions(uuid,integer),public.rj530_load(uuid,text,uuid),public.rj530_save(uuid,text,uuid,jsonb),public.rj530_report(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.rj530_sessions(uuid,integer),public.rj530_load(uuid,text,uuid),public.rj530_save(uuid,text,uuid,jsonb),public.rj530_report(uuid,uuid,integer) to authenticated;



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
 select 'manual'::text as kind,x.id as source_id,x.title::text as title,x.provider::text as category,x.completed_on::date as day,x.minutes::integer as minutes,case when x.status='denied' and x.review_note like 'Reclassified as %' then 'reclassified' else x.status::text end as status,coalesce(x.description,'')::text as description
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


-- Fail the whole migration with a clear message when the live core schema
-- differs from the field names used by this release.
do $$
declare pair text[]; col text;
begin
 foreach pair slice 1 in array array[
  ['rj_manual_training','reviewed_by,reviewed_at,review_note'],
  ['rj_training_records','event_id,user_id,minutes,verified_by,verified_at,identity_at_record']
 ] loop
  foreach col in array string_to_array(pair[2],',') loop
   if not exists(select 1 from information_schema.columns where table_schema='public' and table_name=pair[1] and column_name=col) then
    raise exception 'RC532 core schema differs: %.% missing. Stop and provide this error.',pair[1],col;
   end if;
  end loop;
 end loop;
end $$;

-- Existing RC514a identifies the authorized founder account. Do not grant this
-- privilege to other officers, or to an unverified/archived department.
create or replace function public.rj532_self_training(d uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(auth.uid()='19343d32-832d-4fba-b734-3e61e9e3cb7f'::uuid,false)
 and coalesce(public.rj530_officer(d),false)
$$;

-- Preserve the legacy RPC for every other reviewer.
create or replace function public.rj532_review(x uuid,decision boolean,note text)
returns void language plpgsql security definer set search_path='' as $$
declare r public.rj_manual_training%rowtype;
begin
 select * into r from public.rj_manual_training where id=x for update;
 if not found or r.status<>'pending' or decision is null or not public.rj530_officer(r.department_id) then
  raise exception 'Pending training unavailable or training officer required' using errcode='42501';
 end if;
 if r.user_id<>auth.uid() then
  perform public.rj_review_manual(x,decision,note); return;
 end if;
 if not public.rj532_self_training(r.department_id) then raise exception 'Independent review required' using errcode='42501';end if;
 update public.rj_manual_training set status=case when decision then 'verified' else 'denied' end,
 reviewed_at=now(),reviewed_by=auth.uid(),review_note=left(coalesce(note,''),1000) where id=x;
 insert into public.audit_log(department_id,actor,action,detail)
 values(r.department_id,auth.uid(),'manual training self-review',jsonb_build_object('record',x,'approved',decision,'self_review',true));
end $$;

create or replace function public.rj532_verify(e uuid,u uuid,m integer)
returns void language plpgsql security definer set search_path='' as $$
declare ev public.rj_training_events%rowtype; old public.rj_training_records%rowtype; nm text;
begin
 select * into ev from public.rj_training_events where id=e for update;
 if not found or ev.cancelled or ev.starts_at>now() or m is null or m not between 1 and 1440
 or not public.rj530_officer(ev.department_id) or not coalesce(public.rj_module(ev.department_id,'training_calendar'),false)
 then raise exception 'Completed training unavailable or training officer required' using errcode='42501';end if;
 if u<>auth.uid() then perform public.rj_verify_training(e,u,m);return;end if;
 if not public.rj532_self_training(ev.department_id) then raise exception 'Independent review required' using errcode='42501';end if;
 select p.display_name into nm from public.profiles p where p.id=u;
 if not found then raise exception 'Member profile missing';end if;
 select * into old from public.rj_training_records r where r.event_id=e and r.user_id=u for update;
 if exists(select 1 from public.rj_training_evolution_allocations a where a.kind='event' and a.source_id=e and a.user_id=u and
 coalesce((select sum((v->>'minutes')::integer) from jsonb_array_elements(a.evolutions) v),0)>m)
 then raise exception 'Reduce training evolution allocations before reducing verified minutes';end if;
 if old.event_id is null then
  if exists(select 1 from public.rj_manual_training a where a.department_id=ev.department_id and a.user_id=u and a.status<>'denied'
   and lower(btrim(a.title))=lower(btrim(ev.title)) and a.completed_on between (ev.starts_at at time zone 'UTC')::date-1 and (ev.starts_at at time zone 'UTC')::date+1)
  then raise exception 'Matching manual training exists; review it first';end if;
  insert into public.rj_training_records(event_id,user_id,minutes,verified_at,verified_by,identity_at_record)
  values(e,u,m,now(),auth.uid(),nm);
 else
  update public.rj_training_records set minutes=m,verified_at=now(),verified_by=auth.uid() where event_id=e and user_id=u;
 end if;
 insert into public.audit_log(department_id,actor,action,detail)
 values(ev.department_id,auth.uid(),'hosted training self-review',jsonb_build_object('event',e,'member',u,'old_minutes',old.minutes,'minutes',m,'self_review',true));
end $$;

-- Historical entry uses existing RPCs, then verifies only the explicitly
-- authorized account. All other members follow their existing review rules.
create or replace function public.rj532_entry(d uuid,people uuid[],k text,t text,p text,dt timestamptz,day date,m integer,notes text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid; r jsonb; pending int:=0; n int:=0;
begin
 if k is null or k not in ('training','work','meeting') or people is null or cardinality(people) not between 1 and 250 or
 cardinality(people)<>(select count(distinct v) from unnest(people) v)
 then raise exception 'Select one or more distinct members';end if;
 -- Entire roster entry is one transaction.
 foreach u in array people loop
  if k='training' then
   r:=public.rj531_manual(d,u,t,p,day,m,notes);
   if r->>'id' is null or coalesce(r->>'status','') not in ('pending','verified') then raise exception 'Training entry was not saved';end if;
   if u=auth.uid() and public.rj532_self_training(d) and r->>'status'='pending' then
    perform public.rj532_review((r->>'id')::uuid,true,'Officer-entered completed training'); 
   elsif r->>'status'='pending' then pending:=pending+1;
   end if;
  else r:=public.rj531_activity(d,u,k,t,dt,m,notes);
  end if;
  n:=n+1;
 end loop;
 return jsonb_build_object('count',n,'pending',pending);
end $$;

-- Keep old training rows/evidence/evolutions for provenance. The manual source
-- becomes non-creditable (denied with a clear reclassification note); the
-- completed hosted source is canceled, retaining its original records.
-- New attendance is created before source credit is removed, in one transaction.
create or replace function public.rj532_reclassify(d uuid,k text,s uuid,u uuid,target text,dt timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare a public.rj_manual_training%rowtype; e public.rj_training_events%rowtype;
 people uuid[]; x uuid; activity_title text; notes text; mins integer; sid uuid; answer jsonb; n int;
begin
 if target is null or target not in ('work','meeting') or k is null or k not in ('manual','training') or not public.rj530_officer(d) then
  raise exception 'Training and attendance officer required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('rj531-activity:'||d::text,0));
 if k='manual' then
  select * into a from public.rj_manual_training where id=s and department_id=d and user_id=u for update;
  if not found or a.status not in ('pending','verified') then raise exception 'Training record no longer available';end if;
  if u=auth.uid() and not public.rj532_self_training(d) then raise exception 'Independent review required';end if;
  if dt is null or (dt at time zone 'UTC')::date not between a.completed_on-1 and a.completed_on+1 then raise exception 'Choose the actual start time on the training date';end if;
  people:=array[u];activity_title:=a.title;notes:=coalesce(a.description,'');mins:=a.minutes;
 else
  select * into e from public.rj_training_events where id=s and department_id=d for update;
  if not found or e.cancelled then raise exception 'Training no longer available';end if;
  dt:=e.starts_at;activity_title:=e.title;notes:=left(concat_ws(E'\n',nullif(e.description,''),case when nullif(e.location,'') is not null then 'Location: '||e.location end),4000);mins:=e.planned_minutes;
  -- Work sessions have one shared duration; refuse rather than lose individual
  -- deviations or quietly omit visitors from other departments.
  if exists(select 1 from public.rj_training_records r where r.event_id=s and r.minutes<>mins)
  then raise exception 'Individual training durations differ from the scheduled duration. Correct them or record separate work sessions before conversion.';end if;
  select array_agg(distinct v) into people from (
    select r.user_id v from public.rj_training_records r where r.event_id=s
    union select c.user_id from public.rj_training_checkins c where c.event_id=s
  ) p;
  people:=coalesce(people,array[]::uuid[]);
  if cardinality(people)>0 and e.starts_at>now() then raise exception 'Future training already contains attendance; review it first';end if;
  if auth.uid()=any(people) and not public.rj532_self_training(d) then raise exception 'Independent review required for your own attendance';end if;
 end if;
 if cardinality(people)=0 then
  if not public.rj531_access(d,auth.uid(),'attendance',true) then raise exception 'Attendance officer required';end if;
  if exists(select 1 from public.rj_sessions z where z.department_id=d and not z.cancelled and z.starts_at=dt and lower(btrim(z.title))=lower(btrim(activity_title))) or exists(select 1 from public.rj_calendar_events z where z.department_id=d and not z.cancelled and z.starts_at=dt and lower(btrim(z.title))=lower(btrim(activity_title))) then raise exception 'Matching activity exists; review it before converting';end if;
  perform public.rj_create_session(d=>d,k=>target,t=>activity_title,dt=>dt,m=>mins,n=>notes);
  select z.id into sid from public.rj_sessions z where z.department_id=d and not z.cancelled and z.kind=target and z.title=activity_title and z.starts_at=dt and z.minutes=mins;
  if sid is null then raise exception 'Activity creation not confirmed';end if;
 end if;
 foreach x in array people loop
  if not public.rj531_access(d,x,'attendance',true) then raise exception 'Every attendee must have an active membership in this department; conversion unchanged';end if;
 end loop;
 foreach x in array people loop
  answer:=public.rj531_activity(d,x,target,activity_title,dt,mins,notes);
  if sid is not null and sid is distinct from (answer->>'id')::uuid then raise exception 'Conflicting session';end if;
  sid:=(answer->>'id')::uuid;
 end loop;
 if k='manual' then
  update public.rj_manual_training set status='denied',reviewed_by=auth.uid(),reviewed_at=now(),
   review_note=left('Reclassified as '||target||' (no training credit); session '||sid::text||'. Previous review: '||coalesce(a.review_note,''),1000)
   where id=s;
 else update public.rj_training_events set cancelled=true where id=s;end if;
 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'training reclassified as activity',jsonb_build_object('source_kind',k,'source_id',s,'session_id',sid,'type',target,'members',people,'previous_manual',case when k='manual' then to_jsonb(a) else null end,'previous_event',case when k='training' then to_jsonb(e) else null end));
 return sid;
end $$;

-- Only the known account, in the verified Worcester department, is upgraded to
-- department admin. No cross-department or clinical permission bypass.
do $$
declare x record;
begin
 for x in select m.department_id,m.user_id,m.role from public.memberships m join public.departments d on d.id=m.department_id
  where m.user_id='19343d32-832d-4fba-b734-3e61e9e3cb7f'::uuid and m.status='active'
  and d.verified and d.archived_at is null and upper(btrim(d.state))='VT'
  and lower(btrim(d.name)) in ('worcester fire & rescue','worcester fire and rescue')
  and m.role<>'admin' for update of m
 loop
  update public.memberships set role='admin' where department_id=x.department_id and user_id=x.user_id;
  insert into public.audit_log(department_id,actor,action,detail) values(x.department_id,x.user_id,'owner department admin access enabled',jsonb_build_object('prior_role',x.role,'migration','RC532'));
 end loop;
end $$;

revoke all on function public.rj532_self_training(uuid),public.rj532_review(uuid,boolean,text),public.rj532_verify(uuid,uuid,integer),public.rj532_entry(uuid,uuid[],text,text,text,timestamptz,date,integer,text),public.rj532_reclassify(uuid,text,uuid,uuid,text,timestamptz) from public,anon,authenticated;
grant execute on function public.rj532_self_training(uuid),public.rj532_review(uuid,boolean,text),public.rj532_verify(uuid,uuid,integer),public.rj532_entry(uuid,uuid[],text,text,text,timestamptz,date,integer,text),public.rj532_reclassify(uuid,text,uuid,uuid,text,timestamptz) to authenticated;
notify pgrst,'reload schema';
commit;
select 'RC532 installed' as status;
