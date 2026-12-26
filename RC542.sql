-- ReadyJake RC542 — incident timing and reviewed personnel scene durations.
-- Apply after RC541. Back up Supabase; all changes are transactional.
begin;
set local lock_timeout='10s';

alter table public.rj_call_attendance
 add column if not exists scene_arrived_at timestamptz,
 add column if not exists scene_departed_at timestamptz,
 add column if not exists scene_time_service text;

-- A later ordinary attendance edit must not leave misleading timing metadata.
create or replace function public.rj542_reset_scene_times()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.assignment is distinct from old.assignment or new.minutes is distinct from old.minutes
    or new.recorded_at is distinct from old.recorded_at then
  new.scene_arrived_at:=null;new.scene_departed_at:=null;new.scene_time_service:=null;
 end if;
 return new;
end $$;
drop trigger if exists rj542_reset_scene_times on public.rj_call_attendance;
create trigger rj542_reset_scene_times before update of assignment,minutes,recorded_at on public.rj_call_attendance
for each row execute function public.rj542_reset_scene_times();

-- Same incident-officer authorization as existing analytics and attendance.
create or replace function public.rj542_zone(d uuid)
returns text language sql stable security definer set search_path='' as $$
 select coalesce((select s.timezone from public.rj_run_number_settings s where s.department_id=d),
                 (select s.timezone from public.rj_report_timezones s where s.department_id=d),
                 'America/New_York')
$$;
create or replace function public.rj542_services(c uuid)
returns table(service text) language sql stable security definer set search_path='' as $$
 select unnest(case coalesce(x.call_category,x.dispatch_category,case when x.incident_number like 'WORF %' then 'fire' when x.incident_number like 'WORM %' then 'ems' end)
     when 'both' then array['fire','ems'] when 'fire' then array['fire'] when 'ems' then array['ems'] else array[]::text[] end)
 from public.rj_calls x where x.id=c
 union select m.service from public.rj_response_metrics m where m.call_id=c
$$;

create or replace function public.rj542_timing_workspace(c uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare x public.rj_calls%rowtype; metrics jsonb;
begin
 select * into x from public.rj_calls where id=c;
 if not found or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true then raise exception 'Incident unavailable or officer permission required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('service',s.service,'response_status',coalesce(m.response_status,'undetermined'),
    'dispatched_at',coalesce(m.dispatched_at,x.started_at),'signon_at',m.signon_at,'apparatus_at',m.apparatus_at,
    'scene_at',m.scene_at,'clear_at',m.clear_at,'available_at',m.available_at,'source',m.source,'updated_at',m.updated_at) order by s.service),'[]'::jsonb)
 into metrics from public.rj542_services(c) s left join public.rj_response_metrics m on m.call_id=c and m.service=s.service;
 return jsonb_build_object('timezone',public.rj542_zone(x.department_id),'metrics',metrics,
   'dispatch',public.rj_dispatch_details(c),'attendance',public.rj_incident_attendance_workspace(c));
end $$;

-- Resolve wall-clock inputs in the department's time zone. Reject nonexistent
-- and ambiguous local times rather than guessing which daylight-saving hour.
create or replace function public.rj542_local_time(v text,z text)
returns timestamptz language plpgsql stable set search_path='' as $$
declare t timestamp; a timestamptz; n integer;
begin
 if nullif(btrim(v),'') is null then return null; end if;
 if v !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2})?$' then raise exception 'Enter a local date and time'; end if;
 t:=v::timestamp; a:=t at time zone z;
 if (a at time zone z)<>t then raise exception 'Local time does not exist because of a clock change';end if;
 select count(*) into n from generate_series(-180,180,15) g(i) where ((a+make_interval(mins=>i)) at time zone z)=t;
 if n<>1 then raise exception 'Ambiguous local time because of a clock change; use the existing Analytics correction with explicit UTC offset';end if;
 return a;
end $$;

-- Correct analytics and explicitly chosen verified Scene responders together.
-- Preserve all other verified/pending/denied records and original dispatch.
create or replace function public.rj542_save_timing(c uuid,svc text,expected timestamptz,p jsonb,people jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; oldm public.rj_response_metrics%rowtype; att public.rj_call_attendance%rowtype;
 z text; k text; ts timestamptz; disp timestamptz; signon timestamptz; apparatus timestamptz; scene timestamptz; cleared timestamptz; available timestamptz;
 arr timestamptz; dep timestamptz; r jsonb; person uuid; mins integer; n integer:=0; seen uuid[]:='{}'; reason text;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true or x.cancelled then raise exception 'Incident unavailable or officer permission required';end if;
 if svc is null or not exists(select 1 from public.rj542_services(c) s where s.service=svc) then raise exception 'Select a classified service on this incident';end if;
 if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(people) is distinct from 'array' or jsonb_array_length(people)>250 then raise exception 'Invalid timing request';end if;
 reason:=btrim(p->>'reason');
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
 if disp is null or signon<disp or apparatus<disp or scene<disp or (cleared is not null and (scene is null or cleared<scene))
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
  update public.rj_call_attendance set scene_arrived_at=arr,scene_departed_at=dep,scene_time_service=svc
  where call_id=c and user_id=person and department_id=x.department_id;
  insert into public.audit_log(department_id,actor,action,detail)
  values(x.department_id,auth.uid(),'personnel scene time corrected',jsonb_build_object('call',c,'member',person,'service',svc,'reason',reason,'before_minutes',att.minutes,'arrived_at',arr,'departed_at',dep,'minutes',mins));
  n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function public.rj542_reset_scene_times(),public.rj542_zone(uuid),public.rj542_services(uuid),public.rj542_local_time(text,text),public.rj542_timing_workspace(uuid),public.rj542_save_timing(uuid,text,timestamptz,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.rj542_timing_workspace(uuid),public.rj542_save_timing(uuid,text,timestamptz,jsonb,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
