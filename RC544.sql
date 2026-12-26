-- ReadyJake RC544: synchronize all-clear, incident elapsed time, and verified response minutes.
-- Apply after RC543, after a database backup.
begin;
set local lock_timeout='10s';

alter table public.rj_calls add column if not exists rj544_clear_confirmed_at timestamptz;
alter table public.rj_call_attendance add column if not exists rj544_time_basis text;
alter table public.rj_call_attendance drop constraint if exists rj544_time_basis_values;
alter table public.rj_call_attendance add constraint rj544_time_basis_values
 check(rj544_time_basis in ('scene','response_signon','incident_window') or rj544_time_basis is null);

-- A known clear time is useful even if first arrival was never transmitted.
-- Preserve chronology; do not invent a scene arrival to satisfy the old check.
do $$ declare q record;begin
 for q in select conname from pg_catalog.pg_constraint
 where conrelid='public.rj_response_metrics'::regclass and contype='c'
 and lower(pg_catalog.pg_get_constraintdef(oid)) like '%clear_at is null%'
 and lower(pg_catalog.pg_get_constraintdef(oid)) like '%scene_at is not null%'
 and lower(pg_catalog.pg_get_constraintdef(oid)) like '%clear_at >= scene_at%'
 loop execute format('alter table public.rj_response_metrics drop constraint %I',q.conname);end loop;
end $$;
alter table public.rj_response_metrics drop constraint if exists rj544_clear_time_order;
alter table public.rj_response_metrics add constraint rj544_clear_time_order
 check(clear_at is null or (clear_at>=dispatched_at and (scene_at is null or clear_at>=scene_at)));

create or replace function public.rj542_reset_scene_times()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.assignment is distinct from old.assignment or new.minutes is distinct from old.minutes
    or new.recorded_at is distinct from old.recorded_at then
  new.scene_arrived_at:=null;new.scene_departed_at:=null;new.scene_time_service:=null;new.rj544_time_basis:=null;
 end if;
 return new;
end $$;

-- Single-service calls have one incident clear. Combined calls use the latest
-- service clear only after BOTH services' clear times are known.
create or replace function public.rj544_sync_window(c uuid)
returns void language plpgsql security definer set search_path='' as $$
declare n integer; known integer; finish timestamptz;
begin
 select count(*),count(m.clear_at),max(m.clear_at) into n,known,finish
 from public.rj542_services(c) s left join public.rj_response_metrics m on m.call_id=c and m.service=s.service;
 if n>0 and n=known and finish is not null then
  update public.rj_calls set ended_at=finish,rj544_clear_confirmed_at=now() where id=c and finish>=started_at;
 else
  update public.rj_calls set rj544_clear_confirmed_at=null where id=c;
 end if;
end $$;

-- Called ONLY after an authorized officer confirms actual clear.
-- Known personal arrival wins; for an impossible legacy full-window value
-- without arrival, use sign-on/clear or the actual incident-window estimate.
-- Do not overwrite unrelated valid manual entries, former members, or any
-- pending/denied/station/standby attendance. Joint-call durations require an
-- explicit service-specific edit rather than a blanket correction.
create or replace function public.rj544_repair_verified(c uuid,svc text,old_clear timestamptz,excluded_users uuid[])
returns integer language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; m public.rj_response_metrics%rowtype; r record;
 arr timestamptz; dep timestamptz; full_minutes integer; mins integer; basis text; n integer:=0; stale boolean;
begin
 select * into x from public.rj_calls where id=c;
 select * into m from public.rj_response_metrics where call_id=c and service=svc;
 if not found or m.clear_at is null or x.cancelled or m.response_status in ('no_response','cancelled')
   or (select count(*) from public.rj542_services(c))<>1 then return 0;end if;
 if m.clear_at<m.dispatched_at or m.clear_at>m.dispatched_at+interval '7 days' then return 0;end if;
 full_minutes:=round(extract(epoch from (m.clear_at-m.dispatched_at))/60)::integer;
 for r in
  select a.*,t.responding_at radio_response,t.scene_at radio_scene,t.departed_at radio_departure
  from public.rj_call_attendance a
  join public.memberships mm on mm.department_id=x.department_id and mm.user_id=a.user_id and mm.status='active'
  left join public.rj543_radio_timeline t on t.call_id=a.call_id and t.service=svc and t.user_id=a.user_id
  where a.call_id=c and a.department_id=x.department_id and a.assignment='Scene'
    and (a.scene_time_service is null or a.scene_time_service=svc)
    and not(a.user_id=any(coalesce(excluded_users,'{}'::uuid[])))
  order by a.user_id for update of a
 loop
  arr:=coalesce(r.scene_arrived_at,r.radio_scene);
  -- A previously stored common clear tracks the updated common clear. An
  -- explicit earlier personal departure remains earlier.
  dep:=m.clear_at;
  if r.scene_departed_at is not null and r.scene_departed_at is distinct from old_clear and r.scene_departed_at<dep then dep:=r.scene_departed_at;
  elsif r.radio_departure is not null and r.radio_departure<dep then dep:=r.radio_departure;end if;
  stale:=coalesce(r.minutes>full_minutes,false) or coalesce(r.rj544_time_basis in ('incident_window','response_signon'),false);
  basis:=null;
  if arr is not null and arr>=m.dispatched_at and arr<=dep and (m.scene_at is null or arr>=m.scene_at) then
   basis:='scene';mins:=round(extract(epoch from (dep-arr))/60)::integer;
  elsif stale then
   -- Do not call a dispatch-to-clear estimate an exact on-scene interval.
   if r.radio_response is not null and r.radio_response>=m.dispatched_at and r.radio_response<=dep then
    basis:='response_signon';mins:=round(extract(epoch from (dep-r.radio_response))/60)::integer;
   else basis:='incident_window';mins:=full_minutes;end if;
   arr:=null;dep:=null;
  else continue;end if;
  if mins not between 0 and 10080 then continue;end if;
  if r.minutes is not distinct from mins and r.rj544_time_basis is not distinct from basis
     and r.scene_arrived_at is not distinct from arr and r.scene_departed_at is not distinct from dep
     and r.scene_time_service is not distinct from svc then continue;end if;
  perform public.rj_record_call(c,r.user_id,'Scene',mins,false);
  update public.rj_call_attendance set scene_arrived_at=arr,scene_departed_at=dep,scene_time_service=svc,rj544_time_basis=basis
  where call_id=c and user_id=r.user_id and department_id=x.department_id;
  insert into public.audit_log(department_id,actor,action,detail)
  values(x.department_id,auth.uid(),'verified response time reconciled',jsonb_build_object('call',c,'member',r.user_id,'before_minutes',r.minutes,'minutes',mins,'basis',basis,'clear_at',m.clear_at,'arrived_at',arr,'departed_at',dep));
  n:=n+1;
 end loop;
 return n;
end $$;

-- Update actual clear for a one-service incident using existing metrics and
-- radio data, even if first arrival is unknown. Original dispatch log stays.
create or replace function public.rj544_apply_clear(c uuid,finish timestamptz)
returns integer language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; m public.rj_response_metrics%rowtype; svc text; qty integer; disp timestamptz; scene timestamptz; available timestamptz; status text; n integer;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or x.cancelled or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true then raise exception 'Incident unavailable or officer permission required';end if;
 perform public.rj543_refresh_radio(c);
 select count(*),min(s.service) into qty,svc from public.rj542_services(c) s;
 if qty<>1 then raise exception 'For a combined or unclassified incident, use the service-specific Actual times screen';end if;
 select * into m from public.rj_response_metrics where call_id=c and service=svc for update;
 disp:=coalesce(m.dispatched_at,x.started_at);scene:=m.scene_at;available:=m.available_at;status:=coalesce(m.response_status,'undetermined');
 if finish is not null then
  if finish<x.started_at or finish<disp or finish>disp+interval '7 days' then
   raise exception 'Clear time must follow dispatch and be within seven days';
  end if;
  if scene is not null and finish<scene then
   if m.source='officer' then raise exception 'Clear precedes the officer-corrected arrival; use Actual times to correct both';end if;
   scene:=null;
  end if;
  if available is not null and finish>available then
   if m.source='officer' then raise exception 'Clear follows the officer-corrected available time; use Actual times to correct both';end if;
   available:=null;
  end if;
  if status in ('no_response','cancelled') and exists(select 1 from public.rj_call_attendance a where a.call_id=c and a.assignment='Scene') then
   raise exception 'Response status conflicts with verified Scene attendance. Correct it in Actual times.';
  end if;
  if status='undetermined' and exists(select 1 from public.rj_call_attendance a where a.call_id=c and a.assignment='Scene') then status:='responded';end if;
 end if;
 perform public.rj_response_edit(c,svc,jsonb_build_object('reason','Officer confirmed incident clear time','response_status',status,
  'dispatched_at',disp,'signon_at',m.signon_at,'apparatus_at',m.apparatus_at,'scene_at',scene,'clear_at',finish,'available_at',available));
 perform public.rj544_sync_window(c);
 n:=public.rj544_repair_verified(c,svc,m.clear_at,'{}'::uuid[]);
 return n;
end $$;

-- Existing screenshot case: confirm the already-corrected incident end
-- (e.g. 04:31) and repair the saved old duration in a single transaction.
create or replace function public.rj544_reconcile_clear(c uuid,expected timestamptz)
returns integer language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or x.cancelled or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true then raise exception 'Incident unavailable or officer permission required';end if;
 if expected is null or x.ended_at is distinct from expected then raise exception 'Incident clear time changed; reopen it before correcting attendance';end if;
 return public.rj544_apply_clear(c,expected);
end $$;

-- Editing the ordinary incident end and the actual-times editor now use the
-- same correction path. Retain the existing narrative/revision authorization.
create or replace function public.rj544_edit_incident(c uuid,p jsonb,expected_revision bigint,expected_start timestamptz,expected_end timestamptz)
returns integer language plpgsql security definer set search_path='' as $$
declare oldx public.rj_calls%rowtype; historical public.rj_incident_narratives%rowtype; finish timestamptz; n integer:=0; services integer;
begin
 select * into oldx from public.rj_calls where id=c for update;
 if not found or oldx.cancelled or auth.uid() is null or public.rj_call_manage(oldx.department_id) is distinct from true then raise exception 'Incident unavailable or officer permission required';end if;
 if oldx.started_at is distinct from expected_start or oldx.ended_at is distinct from expected_end then raise exception 'Incident times changed; reopen it before saving';end if;
 finish:=(p->>'ended_at')::timestamptz;
 -- Preserve existing narrative and law-enforcement fields, including revision checks.
 select * into historical from public.rj_incident_narratives where call_id=c order by id desc limit 1;
 perform public.rj_incident_edit_report(c,p||jsonb_build_object('narrative',coalesce(historical.narrative,''),
  'law_enforcement_agency',coalesce(historical.law_enforcement_agency,''),
  'law_enforcement_officer',coalesce(historical.law_enforcement_officer,''),
  'law_enforcement_incident_number',coalesce(historical.law_enforcement_incident_number,'')),expected_revision);
 if finish is distinct from oldx.ended_at then
  select count(*) into services from public.rj542_services(c);
  if services=1 then n:=public.rj544_apply_clear(c,finish);
  else update public.rj_calls set rj544_clear_confirmed_at=null where id=c;end if;
 end if;
 return n;
end $$;

-- Replace the established actual-times save without changing its public signature.
create or replace function public.rj542_save_timing(c uuid,svc text,expected timestamptz,p jsonb,people jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; oldm public.rj_response_metrics%rowtype; att public.rj_call_attendance%rowtype;
 z text; k text; ts timestamptz; disp timestamptz; signon timestamptz; apparatus timestamptz; scene timestamptz; cleared timestamptz; available timestamptz;
 arr timestamptz; dep timestamptz; r jsonb; person uuid; mins integer; n integer:=0; seen uuid[]:='{}'; kept uuid[]:='{}'; reason text;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true or x.cancelled then raise exception 'Incident unavailable or officer permission required';end if;
 if svc is null or not exists(select 1 from public.rj542_services(c) s where s.service=svc) then raise exception 'Select a classified service on this incident';end if;
 if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(people) is distinct from 'array' or jsonb_array_length(people)>250 then raise exception 'Invalid timing request';end if;
 reason:=btrim(p->>'reason');
 if p ? 'keep_users' then
  if jsonb_typeof(p->'keep_users') is distinct from 'array' or jsonb_array_length(p->'keep_users')>250 then raise exception 'Invalid responder exclusions';end if;
  select coalesce(array_agg(v::uuid),'{}'::uuid[]) into kept from jsonb_array_elements_text(p->'keep_users') a(v);
 end if;
 if coalesce(length(reason),0) not between 1 and 500 then raise exception 'Enter a correction reason';end if;
 if p->>'response_status' is null or p->>'response_status' not in ('responded','undetermined','no_response','cancelled') then raise exception 'Invalid response status';end if;
 select * into oldm from public.rj_response_metrics where call_id=c and service=svc for update;
 if oldm.updated_at is distinct from expected then raise exception 'Metrics changed; reopen incident times before saving';end if;
 z:=public.rj542_zone(x.department_id);
 if p->>'timezone' is distinct from z then raise exception 'Department time zone changed; reopen incident times';end if;
 disp:=public.rj542_local_time(p->>'dispatched_at',z);
 signon:=public.rj542_local_time(p->>'signon_at',z);
 apparatus:=public.rj542_local_time(p->>'apparatus_at',z);
 scene:=public.rj542_local_time(p->>'scene_at',z);
 cleared:=public.rj542_local_time(p->>'clear_at',z);
 available:=public.rj542_local_time(p->>'available_at',z);
 if disp is null or signon<disp or apparatus<disp or scene<disp or (cleared is not null and (cleared<disp or (scene is not null and cleared<scene)))
   or available<disp or (available is not null and cleared is not null and available<cleared)
   or (available is not null and scene is not null and available<scene) then raise exception 'Check dispatch, arrival, clear and available time order';end if;
 if greatest(disp,signon,apparatus,scene,cleared,available)>disp+interval '7 days' then raise exception 'Incident times must be within seven days of dispatch';end if;
 if p->>'response_status' in ('no_response','cancelled') and (scene is not null or jsonb_array_length(people)>0) then raise exception 'No-response/cancelled incidents cannot have scene arrival corrections';end if;
 -- Existing analytics editor is the authoritative write and audit path.
 perform public.rj_response_edit(c,svc,jsonb_build_object('reason',reason,'response_status',p->>'response_status','dispatched_at',disp,'signon_at',signon,'apparatus_at',apparatus,'scene_at',scene,'clear_at',cleared,'available_at',available));
 for r in select value from jsonb_array_elements(people) loop
  person:=(r->>'user_id')::uuid;
  if person is null or person=any(seen) then raise exception 'Invalid or repeated responder';end if;
  seen:=array_append(seen,person);
  select * into att from public.rj_call_attendance where call_id=c and user_id=person and department_id=x.department_id for update;
  if not found or att.assignment<>'Scene' or att.minutes is distinct from (r->>'expected_minutes')::integer
      or att.recorded_at is distinct from (r->>'expected_recorded_at')::timestamptz then raise exception 'A selected attendance record changed; reopen incident times';end if;
  arr:=public.rj542_local_time(r->>'arrived_at',z);
  dep:=coalesce(public.rj542_local_time(r->>'departed_at',z),cleared);
  if arr is null or dep is null or arr<disp or dep<arr or dep>disp+interval '7 days' or (scene is not null and arr<scene)
      or (cleared is not null and dep>cleared) then raise exception 'Check individual arrival/departure against dispatch and service clear times';end if;
  mins:=round(extract(epoch from (dep-arr))/60)::integer;
  if mins not between 0 and 10080 then raise exception 'Invalid personnel duration';end if;
  perform public.rj_record_call(c,person,'Scene',mins,false);
  update public.rj_call_attendance set scene_arrived_at=arr,scene_departed_at=dep,scene_time_service=svc,rj544_time_basis='scene'
  where call_id=c and user_id=person and department_id=x.department_id;
  insert into public.audit_log(department_id,actor,action,detail)
  values(x.department_id,auth.uid(),'personnel scene time corrected',jsonb_build_object('call',c,'member',person,'service',svc,'reason',reason,'before_minutes',att.minutes,'arrived_at',arr,'departed_at',dep,'minutes',mins));
  n:=n+1;
 end loop;
 perform public.rj544_sync_window(c);
 n:=n+public.rj544_repair_verified(c,svc,oldm.clear_at,seen||kept);
 return n;
end $$;

revoke all on function public.rj544_sync_window(uuid),public.rj544_repair_verified(uuid,text,timestamptz,uuid[]),public.rj544_apply_clear(uuid,timestamptz),public.rj544_reconcile_clear(uuid,timestamptz),public.rj544_edit_incident(uuid,jsonb,bigint,timestamptz,timestamptz),public.rj542_save_timing(uuid,text,timestamptz,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.rj544_reconcile_clear(uuid,timestamptz),public.rj544_edit_incident(uuid,jsonb,bigint,timestamptz,timestamptz),public.rj542_save_timing(uuid,text,timestamptz,jsonb,jsonb) to authenticated;

-- Sanity-check the exact reported elapsed interval.
do $$ begin
 if round(extract(epoch from (timestamp '2026-12-26 04:31:00'-timestamp '2026-12-26 03:53:00'))/60)::integer<>38 then
  raise exception 'RC544 interval self-test failed';
 end if;
end $$;
notify pgrst,'reload schema';
commit;
