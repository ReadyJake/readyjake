-- ReadyJake RC548 — QR apparatus assignment and inherited scene times.
-- Install over RC544 through RC547, then deploy RC548 web files.
-- A single transaction; no incident deletion or data reset.
begin;
set local lock_timeout='10s';

-- Check earlier dependencies before making any changes. RC544 is the baseline.
do $$
begin
 if to_regprocedure('public.rj541_callsigns(text,text[])') is null
 or to_regprocedure('public.rj541_radio_normalize(text)') is null
 or to_regprocedure('public.rj542_services(uuid)') is null
 or to_regprocedure('public.rj542_zone(uuid)') is null
 or to_regprocedure('public.rj542_local_time(text,text)') is null
 or to_regprocedure('public.rj542_timing_workspace(uuid)') is null
 or to_regprocedure('public.rj543_has_radio(text,text)') is null
 or to_regprocedure('public.rj543_compute_radio(uuid)') is null
 or to_regprocedure('public.rj544_repair_verified(uuid,text,timestamptz,uuid[])') is null
 or to_regclass('public.rj543_radio_timeline') is null
 or to_regclass('public.rj543_scan_state') is null
 or not exists(select 1 from information_schema.columns where table_schema='public' and table_name='rj_calls' and column_name='rj544_clear_confirmed_at')
 or not exists(select 1 from information_schema.columns where table_schema='public' and table_name='rj_call_attendance' and column_name='rj544_time_basis')
 then raise exception 'RC546a requires the ReadyJake RC541–RC544 database updates before this repair. No changes were applied.';end if;
end $$;
create or replace function public.rj545_event_body(v text)
returns text language sql immutable set search_path='' as $$
 select btrim(regexp_replace(btrim(v),'^DISP([[:blank:]]*:[[:blank:]]*|[[:blank:]]+)','','i'))
$$;

create or replace function public.rj545_event_service(v text,own_tags text[],services text[],roster_ids text[])
returns text language plpgsql immutable set search_path='' as $$
declare tag text;
begin
 tag:=upper(substring(v from '^([A-Za-z0-9_-]+)(?=[:[:space:]])'));
 if tag='WORF' then
  if 'WORF'=any(own_tags) and 'fire'=any(services) then return 'fire';end if;
  return null;
 elsif tag='WORM' then
  if 'WORM'=any(own_tags) and 'ems'=any(services) then return 'ems';end if;
  return null;
 elsif tag=any(own_tags) and cardinality(services)=1 then return services[1];
 elsif cardinality(services)=1 and exists(
  select 1 from unnest(roster_ids) ids(ident)
  where ident ~ '^[A-Z]+[0-9]+$'
  and upper(v) ~ ('^'||substring(ident from '^[A-Z]+')||'[[:blank:]-]*'||substring(ident from '[0-9]+$')||'([^A-Z0-9]|$)')
 ) then return services[1];end if;
 return null;
end $$;

create or replace function public.rj545_repair_estimates(c uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; m public.rj_response_metrics%rowtype; svc text; eligible uuid[]; excluded uuid[];
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or x.cancelled or x.rj544_clear_confirmed_at is null or auth.uid() is null
    or public.rj_call_manage(x.department_id) is distinct from true then return 0;end if;
 if (select count(*) from public.rj542_services(c))<>1 then return 0;end if;
 select s.service into svc from public.rj542_services(c) s;
 select * into m from public.rj_response_metrics where call_id=c and service=svc;
 if not found or m.source is distinct from 'officer' or m.clear_at is null or m.clear_at is distinct from x.ended_at
    or m.response_status in ('no_response','cancelled') then return 0;end if;
 select array_agg(a.user_id) into eligible
 from public.rj_call_attendance a
 join public.memberships mm on mm.department_id=x.department_id and mm.user_id=a.user_id and mm.status='active'
 join public.rj543_radio_timeline t on t.call_id=a.call_id and t.user_id=a.user_id and t.service=svc
 where a.call_id=c and a.department_id=x.department_id and a.assignment='Scene'
   and a.scene_arrived_at is null and a.scene_departed_at is null
   and (a.scene_time_service is null or a.scene_time_service=svc)
   and (a.rj544_time_basis in ('incident_window','response_signon') or (a.rj544_time_basis is null and a.minutes is null))
   and t.scene_at>=m.dispatched_at and (m.scene_at is null or t.scene_at>=m.scene_at)
   and t.scene_at<=least(m.clear_at,coalesce(t.departed_at,m.clear_at));
 if coalesce(cardinality(eligible),0)=0 then return 0;end if;
 select array_agg(a.user_id) into excluded from public.rj_call_attendance a
 where a.call_id=c and not(a.user_id=any(eligible));
 return public.rj544_repair_verified(c,svc,m.clear_at,coalesce(excluded,'{}'::uuid[]));
end $$;

create or replace function public.rj_sync_radio_attendance(c uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare d uuid; report jsonb; r record; n integer:=0; inserted integer; has_dept boolean; mins integer;
begin
 if auth.uid() is null then raise exception 'Sign-in required';end if;
 select department_id into d from public.rj_calls where id=c and not coalesce(cancelled,false);
 if d is null then return 0;end if;
 if not exists(select 1 from public.memberships m where m.department_id=d and m.user_id=auth.uid() and m.status='active' and (m.role='admin' or exists(select 1 from public.rj_officer_permissions p where p.department_id=d and p.user_id=auth.uid() and p.permission='attendance'))) then raise exception 'Attendance permission required';end if;
 perform pg_advisory_xact_lock(hashtextextended(c::text,498));
 report:=public.rj_dispatch_details(c);
 if report is null then return 0;end if;
 perform public.rj543_refresh_radio(c);
 perform public.rj545_repair_estimates(c);
 select exists(select 1 from information_schema.columns where table_schema='public' and table_name='rj_call_submissions' and column_name='department_id') into has_dept;
 for r in
  with candidates as (
   select x.user_id,x.assignment from jsonb_to_recordset(report->'candidates') as x(user_id uuid,assignment text) where x.assignment is not null
   union all select t.user_id,'Scene'::text from public.rj543_radio_timeline t where t.call_id=c and t.scene_at is not null
  ), grouped as (
   select q.user_id,case when bool_or(q.assignment='Scene') then 'Scene' when bool_or(q.assignment='Station') then 'Station' else 'Standby' end assignment
   from candidates q group by q.user_id
  )
  select g.user_id,g.assignment,t.scene_at,t.departed_at,t.clear_at,t.service_count
  from grouped g left join lateral (
   select min(rt.scene_at) scene_at,min(rt.departed_at) departed_at,min(m.clear_at) clear_at,count(*) service_count
   from public.rj543_radio_timeline rt left join public.rj_response_metrics m on m.call_id=rt.call_id and m.service=rt.service
   where rt.call_id=c and rt.user_id=g.user_id and rt.scene_at is not null
  ) t on true
 loop
  if exists(select 1 from public.rj_call_attendance a where a.call_id=c and a.user_id=r.user_id) or exists(select 1 from public.rj_call_submissions s where s.call_id=c and s.user_id=r.user_id) then continue;end if;
  mins:=null;
  if r.assignment='Scene' and r.service_count=1 and r.scene_at is not null
    and coalesce(r.departed_at,r.clear_at)>=r.scene_at
    and (r.clear_at is null or r.departed_at is null or r.departed_at<=r.clear_at)
    and coalesce(r.departed_at,r.clear_at)<=r.scene_at+interval '7 days' then
   mins:=round(extract(epoch from (coalesce(r.departed_at,r.clear_at)-r.scene_at))/60)::integer;
  end if;
  if has_dept then
   execute format('insert into public.rj_call_submissions(call_id,user_id,department_id,assignment,minutes,status) values ($1,$2,$3,%L,$4,%L) on conflict do nothing',r.assignment,'pending') using c,r.user_id,d,mins;
  else
   execute format('insert into public.rj_call_submissions(call_id,user_id,assignment,minutes,status) values ($1,$2,%L,$3,%L) on conflict do nothing',r.assignment,'pending') using c,r.user_id,mins;
  end if;
  get diagnostics inserted=row_count;n:=n+inserted;
 end loop;
 return n;
end $$;

create or replace function public.rj543_timing_workspace(c uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d uuid; data jsonb; radio jsonb;
begin
 select department_id into d from public.rj_calls where id=c;
 if not found or auth.uid() is null or public.rj_call_manage(d) is distinct from true then raise exception 'Incident unavailable or officer permission required';end if;
 perform public.rj543_refresh_radio(c);
 perform public.rj545_repair_estimates(c);
 data:=public.rj542_timing_workspace(c);
 select coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object('name',public.rj_identity(d,t.user_id)) order by t.service,t.responding_at,t.scene_at,t.user_id),'[]'::jsonb)
 into radio from public.rj543_radio_timeline t where t.call_id=c;
 return data||jsonb_build_object('radio',radio);
end $$;

revoke all on function public.rj545_event_body(text),public.rj545_event_service(text,text[],text[],text[]),public.rj545_repair_estimates(uuid) from public,anon,authenticated;
revoke all on function public.rj_sync_radio_attendance(uuid),public.rj543_timing_workspace(uuid) from public,anon,authenticated;
grant execute on function public.rj_sync_radio_attendance(uuid),public.rj543_timing_workspace(uuid) to authenticated;

create or replace function public.rj543_event_kind(v text)
returns text language plpgsql immutable set search_path='' as $$
declare resp boolean; scene boolean; dep boolean;
begin
 if v is null or v ~* '\m(not|unable|cancel[[:alpha:]]*|request[[:alpha:]]*|needed|no[[:space:]]+response|did[[:space:]]+not|will[[:space:]]+be|maybe)\M' then return null; end if;
 resp:=v ~* '\m(responding|responded|resp|to[[:space:]-]+scene|en[[:space:]-]*route|sign(ed)?[[:space:]-]*on)\M';
 scene:=v ~* '\m(on[[:space:]-]*scene|o[[:space:]]*/[[:space:]]*s)\M';
 dep:=v ~* '\m(c[[:space:]]*/[[:space:]]*r|clear(ed)?[[:space:]]+(of[[:space:]]+)?scene|clear[[:space:]]+(and[[:space:]]+)?returning|all([[:space:]]+(units|personnel|apparatus|responders))?[[:space:]]+clear|returning)\M';
 if resp::integer+scene::integer+dep::integer<>1 then return null;end if;
 return case when resp then 'responding' when scene then 'scene' when dep then 'departed' end;
end $$;

create or replace function public.rj546_apparatus_ids(d uuid)
returns table(ident text) language sql stable security definer set search_path='' as $$
 with names as (
  select distinct public.rj541_radio_normalize(v) n
  from public.rj_apparatus a cross join lateral unnest(array[a.unit_number::text,a.name::text]) u(v)
  where a.department_id=d
 ), ids as (
  select n ident from names
  union all select (case substring(n from '^[A-Z]+')
   when 'ENGINE' then 'E' when 'TANKER' then 'T' when 'TENDER' then 'T'
   when 'RESCUE' then 'R' when 'LADDER' then 'L' when 'BRUSH' then 'B'
   when 'SQUAD' then 'S' when 'UTILITY' then 'U' end)||substring(n from '[0-9]+$')
  from names where n ~ '^(ENGINE|TANKER|TENDER|RESCUE|LADDER|BRUSH|SQUAD|UTILITY)[0-9]+$'
 )
 select distinct ident from ids where ident ~ '^[A-Z]+[0-9]+$' and length(ident)<=24
$$;

-- A service-wide status must have the department/service tag with no
-- individual callsign or apparatus preceding the status. Do NOT use a
-- resource's C/R, in-service, or in-quarters as the final service clear.
create or replace function public.rj546_whole_clear(v text,tags text[])
returns boolean language plpgsql immutable set search_path='' as $$
declare tag text; body text;
begin
 tag:=upper(substring(v from '^([A-Za-z0-9_-]+)(?=[:[:space:]])'));
 if tag is null or not coalesce(tag=any(tags),false) then return false;end if;
 body:=regexp_replace(v,'^[A-Za-z0-9_-]+([[:blank:]]*:[[:blank:]]*|[[:blank:]]+)','');
 return coalesce(body ~* '^(returning|clear(ed)?[[:space:]]+(of[[:space:]]+)?scene|all([[:space:]]+(units|personnel|apparatus|responders))?[[:space:]]+(returning|clear(ed)?([[:space:]]+(of[[:space:]]+)?scene)?([[:space:],/]+(and[[:space:]]+)?returning)?|c[[:space:]]*/[[:space:]]*r))[[:space:]]*[.!]?[[:space:]]*$',false);
end $$;

-- If a subsequent service-scoped scene/response/individual departure proves
-- the earlier clear premature, leave final clear unknown until confirmed.
create or replace function public.rj546_valid_clear(first_scene timestamptz,final_clear timestamptz,last_activity timestamptz)
returns timestamptz language sql immutable set search_path='' as $$
 select case when first_scene is not null and final_clear>=first_scene
   and (last_activity is null or final_clear>=last_activity) then final_clear end
$$;

-- Reconcile the existing canonical service row, used by analytics, CSV, and
-- incident views. Never overwrite an officer-corrected metric.
create or replace function public.rj546_reconcile_service(c uuid)
returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype;i public.rj_dispatch_imports%rowtype;tags text[]; r record; m public.rj_response_metrics%rowtype;
 first_scene timestamptz; final_clear timestamptz; new_status text; contradiction boolean;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or x.cancelled then return;end if;
 select * into i from public.rj_dispatch_imports where call_id=c and department_id=x.department_id;
 if not found then return;end if;
 select array_agg(distinct upper(split_part(a.v,' ',1))) into tags
 from unnest(array_append(coalesce(i.aliases,'{}'::text[]),i.incident_number)) a(v)
 where a.v ~ '^[A-Za-z0-9_-]+[[:space:]]';
 if i.agency ~ '^[A-Za-z0-9_-]+$' then tags:=array_append(coalesce(tags,'{}'::text[]),upper(i.agency));end if;
 contradiction:=coalesce(i.narrative ~* '\m(no response|unable to respond|cancel(l)?ed)\M',false);
 for r in
  select e.svc,min(e.at_time) filter(where e.event_kind='scene') first_scene,
   max(e.at_time) filter(where e.event_kind='departed' and public.rj546_whole_clear(e.event_text,tags)) final_clear,
   max(e.at_time) last_activity,
   min(e.at_time) filter(where e.event_kind='responding' and exists(
    select 1 from public.rj546_apparatus_ids(x.department_id) a where public.rj543_has_radio(e.event_text,a.ident)
   )) apparatus_at
  from public.rj543_log_events(c) e group by e.svc
 loop
  select * into m from public.rj_response_metrics where call_id=c and service=r.svc for update;
  if not found then
   if r.first_scene is null then continue;end if;
   insert into public.rj_response_metrics(call_id,service,dispatched_at,scene_at,clear_at,apparatus_at,response_status,source)
   values(c,r.svc,x.started_at,r.first_scene,public.rj546_valid_clear(r.first_scene,r.final_clear,r.last_activity),r.apparatus_at,
    case when contradiction then 'undetermined' else 'responded' end,'dispatch');
   continue;
  end if;
  if m.source<>'dispatch' or m.response_status in ('no_response','cancelled') then continue;end if;
  first_scene:=least(m.scene_at,case when r.first_scene>=m.dispatched_at then r.first_scene end);
  final_clear:=public.rj546_valid_clear(first_scene,r.final_clear,r.last_activity);
  -- Retain the existing status unless affirmative arrival resolves an
  -- undetermined response, and never manufacture a clear from a last arrival.
  new_status:=case when m.response_status='undetermined' and r.first_scene is not null and not contradiction then 'responded' else m.response_status end;
  update public.rj_response_metrics
  set scene_at=first_scene,clear_at=final_clear,
      apparatus_at=least(m.apparatus_at,case when r.apparatus_at>=m.dispatched_at then r.apparatus_at end),
      response_status=new_status,updated_at=now()
  where call_id=c and service=r.svc and source='dispatch'
    and (scene_at,clear_at,apparatus_at,response_status) is distinct from
        (first_scene,final_clear,least(m.apparatus_at,case when r.apparatus_at>=m.dispatched_at then r.apparatus_at end),new_status);
 end loop;
end $$;
create or replace function public.rj543_log_events(c uuid)
returns table(svc text,at_time timestamptz,event_kind text,event_text text,log_line text,line_no bigint)
language plpgsql stable security definer set search_path='' as $$
declare x public.rj_calls%rowtype; i public.rj_dispatch_imports%rowtype; z text; localday date; prior time; clk time;
 raw record; m text[]; services text[]; own_tags text[]; roster_ids text[]; k text; stamp timestamp; t timestamptz;
begin
 select * into x from public.rj_calls where id=c;
 if not found or x.cancelled then return;end if;
 select * into i from public.rj_dispatch_imports where call_id=c and department_id=x.department_id;
 if not found then return;end if;
 select array_agg(s.service order by s.service) into services from public.rj542_services(c) s;
 if coalesce(cardinality(services),0)=0 then return;end if;
 select array_agg(distinct upper(split_part(a.v,' ',1))) into own_tags
 from unnest(array_append(coalesce(i.aliases,'{}'::text[]),i.incident_number)) a(v)
 where a.v ~ '^[A-Za-z0-9_-]+[[:space:]]';
 if i.agency ~ '^[A-Za-z0-9_-]+$' then own_tags:=array_append(coalesce(own_tags,'{}'::text[]),upper(i.agency));end if;
 select array_agg(distinct ids.ident) into roster_ids
 from (
  select ri.ident from public.memberships mm cross join lateral public.rj541_callsigns(mm.radio_id,mm.radio_aliases) ri
  where mm.department_id=x.department_id and mm.status='active'
  union select a.ident from public.rj546_apparatus_ids(x.department_id) a
 ) ids;
 z:=case when 'WORF'=any(own_tags) or 'WORM'=any(own_tags) then 'America/New_York' else public.rj542_zone(x.department_id) end;
 localday:=(x.started_at at time zone z)::date;prior:=(x.started_at at time zone z)::time;
 for raw in select l,ord from regexp_split_to_table(coalesce(i.narrative,''),E'\\r?\\n') with ordinality r(l,ord) loop
  m:=regexp_match(raw.l,'^[[:space:]]*([0-9]{1,2}):([0-9]{2})(:([0-9]{2}))?[[:space:]]+(.+)$');
  if m is null then continue;end if;
  if m[1]::integer>23 or m[2]::integer>59 or coalesce(m[4],'0')::integer>59 then continue;end if;
  clk:=make_time(m[1]::integer,m[2]::integer,coalesce(m[4],'0')::double precision);
  if clk<prior and prior-clk>interval '12 hours' then localday:=localday+1;end if;prior:=clk;
  stamp:=localday+clk;
  begin t:=public.rj542_local_time(to_char(stamp,'YYYY-MM-DD"T"HH24:MI:SS'),z);exception when others then continue;end;
  if t<x.started_at or t>x.started_at+interval '7 days' then continue;end if;
  event_text:=public.rj545_event_body(m[5]);
  svc:=public.rj545_event_service(event_text,own_tags,services,roster_ids);
  if svc is null then continue;end if;
  k:=public.rj543_event_kind(event_text);if k is null then continue;end if;
  at_time:=t;event_kind:=k;log_line:=raw.l;line_no:=raw.ord;return next;
 end loop;
end $$;
create or replace function public.rj543_refresh_radio(c uuid)
returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; r record; report_text text; contradictory boolean; scan_hash text; dispatch_sig text; roster_sig text;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found then return;end if;
 select i.narrative,md5(concat_ws('|',i.narrative,i.incident_number,i.agency,i.aliases::text)) into report_text,dispatch_sig
 from public.rj_dispatch_imports i where i.call_id=c and i.department_id=x.department_id;
 select md5(coalesce(jsonb_agg(jsonb_build_array(m.user_id,m.radio_id,m.radio_aliases) order by m.user_id)::text,'[]')) into roster_sig
 from public.memberships m where m.department_id=x.department_id and m.status='active';
 scan_hash:='RC546:'||md5(concat_ws('|','RC546',x.started_at::text,x.cancelled::text,x.call_category,x.dispatch_category,public.rj542_zone(x.department_id),dispatch_sig,roster_sig,(select string_agg(a.ident,',' order by a.ident) from public.rj546_apparatus_ids(x.department_id) a)));
 if exists(select 1 from public.rj543_scan_state q where q.call_id=c and q.fingerprint=scan_hash) then return;end if;
 with computed as materialized(select * from public.rj543_compute_radio(c)),
 upserted as (
  insert into public.rj543_radio_timeline(call_id,service,user_id,responding_at,scene_at,departed_at,responding_line,scene_line,departed_line)
  select c,q.service,q.user_id,q.responding_at,q.scene_at,q.departed_at,q.responding_line,q.scene_line,q.departed_line from computed q
  on conflict(call_id,service,user_id) do update set responding_at=excluded.responding_at,scene_at=excluded.scene_at,departed_at=excluded.departed_at,
   responding_line=excluded.responding_line,scene_line=excluded.scene_line,departed_line=excluded.departed_line
  where (public.rj543_radio_timeline.responding_at,public.rj543_radio_timeline.scene_at,public.rj543_radio_timeline.departed_at,public.rj543_radio_timeline.responding_line,public.rj543_radio_timeline.scene_line,public.rj543_radio_timeline.departed_line)
   is distinct from (excluded.responding_at,excluded.scene_at,excluded.departed_at,excluded.responding_line,excluded.scene_line,excluded.departed_line)
  returning 1
 )
 delete from public.rj543_radio_timeline t where t.call_id=c and not exists(select 1 from computed q where q.service=t.service and q.user_id=t.user_id);
 insert into public.rj543_scan_state(call_id,fingerprint) values(c,scan_hash) on conflict(call_id) do update set fingerprint=excluded.fingerprint;
 if x.cancelled then return;end if;
 contradictory:=coalesce(report_text ~* '\m(no response|unable to respond|cancel(l)?ed)\M',false);
 for r in select t.service,min(t.responding_at) responding_at,min(t.scene_at) scene_at from public.rj543_radio_timeline t where t.call_id=c group by t.service loop
  if r.responding_at is null and r.scene_at is null then continue;end if;
  insert into public.rj_response_metrics(call_id,service,response_status,dispatched_at,signon_at,scene_at,source)
  values(c,r.service,case when r.scene_at is not null and not contradictory then 'responded' else 'undetermined' end,x.started_at,r.responding_at,r.scene_at,'dispatch')
  on conflict(call_id,service) do update set
   signon_at=least(public.rj_response_metrics.signon_at,case when excluded.signon_at>=public.rj_response_metrics.dispatched_at then excluded.signon_at end),
   scene_at=least(public.rj_response_metrics.scene_at,case when excluded.scene_at>=public.rj_response_metrics.dispatched_at and (public.rj_response_metrics.clear_at is null or excluded.scene_at<=public.rj_response_metrics.clear_at) then excluded.scene_at end),
   response_status=case when public.rj_response_metrics.response_status='undetermined' and public.rj_response_metrics.scene_at is null and excluded.scene_at>=public.rj_response_metrics.dispatched_at and (public.rj_response_metrics.clear_at is null or excluded.scene_at<=public.rj_response_metrics.clear_at) and not contradictory then 'responded' else public.rj_response_metrics.response_status end,
   updated_at=now()
  where public.rj_response_metrics.source='dispatch' and public.rj_response_metrics.response_status not in ('cancelled','no_response')
   and ((excluded.signon_at>=public.rj_response_metrics.dispatched_at and (public.rj_response_metrics.signon_at is null or excluded.signon_at<public.rj_response_metrics.signon_at))
     or (excluded.scene_at>=public.rj_response_metrics.dispatched_at and (public.rj_response_metrics.clear_at is null or excluded.scene_at<=public.rj_response_metrics.clear_at) and (public.rj_response_metrics.scene_at is null or excluded.scene_at<public.rj_response_metrics.scene_at)));
 end loop;
 perform public.rj546_reconcile_service(c);
end $$;
create or replace function public.rj_response_report(d uuid, y integer)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare cid uuid;
begin
 if auth.uid() is null or public.rj_call_manage(d) is distinct from true or y not between 1900 and 2200 then raise exception 'Not authorized or invalid year'; end if;
 for cid in select c.id from public.rj_calls c join public.rj_dispatch_imports i on i.call_id=c.id and i.department_id=d
 left join public.rj543_scan_state q on q.call_id=c.id
 where c.department_id=d and not c.cancelled
 and c.started_at>=make_timestamptz(y,1,1,0,0,0,'America/New_York')
 and c.started_at<make_timestamptz(y+1,1,1,0,0,0,'America/New_York')
 and coalesce(q.fingerprint,'') not like 'RC546:%' order by c.id
 loop perform public.rj543_refresh_radio(cid);end loop;
 return coalesce((select jsonb_agg(to_jsonb(t) order by t.started_at,t.service) from (
 select c.id as call_id,c.incident_number,c.kind,c.started_at,c.cancelled,c.call_category,c.dispatch_category,coalesce(r.service,sv.service) service,coalesce(r.response_status,'undetermined') response_status,r.dispatched_at,r.signon_at,r.apparatus_at,r.scene_at,r.clear_at,r.available_at,r.source,
 (select count(*) from public.rj_call_attendance a where a.call_id=c.id and a.assignment='Scene') scene_members,
 (select count(*) from public.rj_call_attendance a where a.call_id=c.id and a.assignment in ('Station','Standby')) station_members
 from public.rj_calls c left join lateral (select service from unnest(case coalesce(c.call_category,c.dispatch_category,case when c.incident_number like 'WORF %' then 'fire' when c.incident_number like 'WORM %' then 'ems' else 'unclassified' end) when 'both' then array['fire','ems'] when 'fire' then array['fire'] when 'ems' then array['ems'] else array[null::text] end) as s(service) union select service from public.rj_response_metrics m where m.call_id=c.id) sv on true left join public.rj_response_metrics r on r.call_id=c.id and r.service=sv.service where c.department_id=d and c.started_at>=make_timestamptz(y,1,1,0,0,0,'America/New_York') and c.started_at<make_timestamptz(y+1,1,1,0,0,0,'America/New_York')) t),'[]'::jsonb);
end $$;

revoke all on function public.rj546_apparatus_ids(uuid),public.rj546_whole_clear(text,text[]),public.rj546_valid_clear(timestamptz,timestamptz,timestamptz),public.rj546_reconcile_service(uuid) from public,anon,authenticated;
revoke all on function public.rj_response_report(uuid,integer) from public,anon,authenticated;
grant execute on function public.rj_response_report(uuid,integer) to authenticated;

do $$ declare t timestamptz;begin
 -- Example: E1 gets there at 10:05 and clears at 10:25, personnel remain
 -- until the department clears at 11:00. Back in quarters is later still.
 if public.rj546_whole_clear('WORF E1 returning',array['WORF'])
 or public.rj546_whole_clear('E1 c/r',array['WORF'])
 or public.rj546_whole_clear('WORF E1 clear scene',array['WORF'])
 or public.rj546_whole_clear('WORF In Service / In Qtrs',array['WORF'])
 or public.rj546_whole_clear('MAS Returning',array['WORF'])
 or not public.rj546_whole_clear('WORF Returning',array['WORF'])
 or not public.rj546_whole_clear('WORF All units clear and returning',array['WORF'])
 or public.rj543_event_kind('WORF all units clear') is distinct from 'departed'
 or public.rj543_event_kind('WORF E1 to scene') is distinct from 'responding'
 or public.rj546_valid_clear('2026-12-26 10:05-05','2026-12-26 10:25-05','2026-12-26 10:45-05') is not null
 or public.rj546_valid_clear('2026-12-26 10:05-05',null,'2026-12-26 10:45-05') is not null
 then raise exception 'RC546 service-clear self-test failed';end if;
 t:=public.rj546_valid_clear('2026-12-26 10:05-05','2026-12-26 11:00-05','2026-12-26 11:00-05');
 if t is distinct from '2026-12-26 11:00-05'::timestamptz
 or extract(epoch from (t-'2026-12-26 10:05-05'::timestamptz))/60 is distinct from 55
 then raise exception 'RC546 first arrival to final departure self-test failed';end if;
end $$;


-- Test the same normalized bodies, service scoping and status/callsign helpers
-- used in production. Assertions run inside the install transaction.
do $$
declare failures integer;
begin
 with logs(clk,body) as (values
  ('03:53','DISP Call received'),('03:53','MAS Dispatched'),('03:53','WORM Dispatched'),
  ('03:55','WORM Responding'),('03:55','DISP worm f1 resp'),('03:57','DISP k2 to scene'),
  ('03:58','MAS MAS2 responding'),('03:58','DISP Montpelier coverage alert sent: TWO needed for station coverage'),
  ('04:03','WORM On Scene'),('04:03','DISP f1 on scene'),('04:03','DISP p14 p11 resp'),
  ('04:04','DISP k2 on scene'),('04:13','DISP p14 p11 on scene'),('04:13','MAS MAS2 on scene'),
  ('04:31','DISP f1 c/r'),('04:33','DISP mas2 transporting'),('04:53','MAS MAS2 arrived'),
  ('05:04','DISP mas2 c/r'),('05:04','MAS MAS2 returning'),('05:04','WORM Returning'),
  ('05:04','WORM In Service / In Qtrs'),('05:06','MAS MAS2 in service / in qtrs')
 ), ids(ident,person) as (values ('F1','F1'),('K5','F1'),('K2','K2'),('P14','P14'),('P11','P11')),
 bodies as (select clk::time at_time,public.rj545_event_body(body) body from logs),
 events as (select at_time,body,public.rj543_event_kind(body) kind from bodies
   where public.rj545_event_service(body,array['WORM'],array['ems'],array['F1','K5','K2','P14','P11'])='ems'),
 actual as (
  select i.person,min(e.at_time) filter(where e.kind='responding') resp,
   min(e.at_time) filter(where e.kind='scene') scene,
   min(e.at_time) filter(where e.kind='departed') departed
  from events e cross join ids i where public.rj543_has_radio(e.body,i.ident) group by i.person
 ), expected(person,resp,scene,mins) as (values
  ('F1',time '03:55',time '04:03',28),('K2',time '03:57',time '04:04',27),
  ('P14',time '04:03',time '04:13',18),('P11',time '04:03',time '04:13',18)
 )
 select count(*) into failures from expected e full join actual a using(person)
 where a.resp is distinct from e.resp or a.scene is distinct from e.scene
   or extract(epoch from (least(coalesce(a.departed,time '04:31'),time '04:31')-a.scene))/60 is distinct from e.mins;
 if failures<>0
 or public.rj545_event_service('mas2 c/r',array['WORM'],array['ems'],array['K2','F1']) is not null
 or public.rj545_event_service('MAS MAS2 on scene',array['WORM'],array['ems'],array['K2','F1']) is not null
 or public.rj545_event_service('WORF K2 on scene',array['WORM'],array['ems'],array['K2']) is not null
 or public.rj545_event_service('K2 on scene',array['WORF','WORM'],array['fire','ems'],array['K2']) is not null
 or public.rj545_event_service('WORM K2 on scene',array['WORF','WORM'],array['fire','ems'],array['K2']) is distinct from 'ems'
 or public.rj543_event_kind('K2 not on scene') is not null
 or public.rj543_event_kind('P14 responding P11 on scene') is not null
 or public.rj543_has_radio('P14 P11 on scene','P1')
 or public.rj545_event_service(public.rj545_event_body('DISP: K-2 on scene'),array['WORM'],array['ems'],array['K2']) is distinct from 'ems'
 then raise exception 'RC545 Capital Dispatch regression self-test failed';end if;
end $$;


revoke all on function public.rj543_event_kind(text),public.rj543_log_events(uuid),public.rj543_refresh_radio(uuid) from public,anon,authenticated;

-- A separately saved personal clear belongs to the member, not the incident.
alter table public.rj_call_attendance add column if not exists rj547_manual_clear boolean not null default false;
create or replace function public.rj542_reset_scene_times()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.assignment is distinct from old.assignment or new.minutes is distinct from old.minutes
    or new.recorded_at is distinct from old.recorded_at then
  new.scene_arrived_at:=null;new.scene_departed_at:=null;new.scene_time_service:=null;new.rj544_time_basis:=null;new.rj547_manual_clear:=false;
 end if;
 return new;
end $$;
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
    and not a.rj547_manual_clear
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
  -- Personal clears may only be changed in the dedicated member editor.
  if att.rj547_manual_clear then continue;end if;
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

-- Exact scene minutes, never estimated when arrival is missing.
create or replace function public.rj547_scene_minutes(a timestamptz,b timestamptz)
returns integer language sql immutable set search_path='' as $$
 select case when a is not null and b>=a and b<=a+interval '7 days'
 then round(extract(epoch from (b-a))/60)::integer end
$$;

-- Saving one member's clear must not modify rj_calls or service metrics.
create or replace function public.rj547_save_member_clear(c uuid,u uuid,svc text,expected timestamptz,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; att public.rj_call_attendance%rowtype;
 m public.rj_response_metrics%rowtype; rt public.rj543_radio_timeline%rowtype;
 z text; arr timestamptz; dep timestamptz; disp timestamptz; mins integer;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or x.cancelled or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true then
  raise exception 'Incident unavailable or officer permission required';end if;
 if svc is null or not exists(select 1 from public.rj542_services(c) s where s.service=svc) then raise exception 'Select the member’s response service';end if;
 if not exists(select 1 from public.memberships mm where mm.department_id=x.department_id and mm.user_id=u and mm.status='active') then raise exception 'Select an active department member';end if;
 select * into att from public.rj_call_attendance a where a.call_id=c and a.user_id=u and a.department_id=x.department_id for update;
 if not found or att.assignment<>'Scene' or att.recorded_at is distinct from expected then raise exception 'Verified attendance changed; reopen Manage attendance';end if;
 if att.scene_time_service is not null and att.scene_time_service<>svc then raise exception 'This attendance is already assigned to another service. Correct that assignment before changing personal times.';end if;
 select * into m from public.rj_response_metrics rm where rm.call_id=c and rm.service=svc;
 if m.response_status in ('no_response','cancelled') then raise exception 'Confirm the service response status before entering scene times';end if;
 select * into rt from public.rj543_radio_timeline t where t.call_id=c and t.user_id=u and t.service=svc;
 z:=public.rj542_zone(x.department_id);
 if jsonb_typeof(p) is distinct from 'object' or p->>'timezone' is distinct from z then raise exception 'Department time zone changed; reopen Manage attendance';end if;
 disp:=coalesce(m.dispatched_at,x.started_at);
 arr:=coalesce(public.rj542_local_time(p->>'arrived_at',z),att.scene_arrived_at,rt.scene_at);
 dep:=public.rj542_local_time(p->>'departed_at',z);
 if dep is null then raise exception 'Enter the actual individual clear time';end if;
 if dep<disp or dep>disp+interval '7 days' or (arr is not null and (arr<disp or arr>dep))
 or (m.scene_at is not null and (dep<m.scene_at or (arr is not null and arr<m.scene_at))) then
  raise exception 'Check that arrival and clear follow dispatch and that clear follows arrival';end if;
 if m.clear_at is not null and dep>m.clear_at then raise exception 'Member clear is after the recorded service-wide all-clear. Correct the incident all-clear first.';end if;
 mins:=public.rj547_scene_minutes(arr,dep);
 perform public.rj_record_call(c,u,'Scene',mins,false);
 update public.rj_call_attendance a
  set scene_arrived_at=arr,scene_departed_at=dep,scene_time_service=svc,
      rj544_time_basis=case when mins is not null then 'scene' end,rj547_manual_clear=true
 where a.call_id=c and a.user_id=u and a.department_id=x.department_id;
 insert into public.audit_log(department_id,actor,action,detail)
 values(x.department_id,auth.uid(),'individual member clear corrected',
 jsonb_build_object('call',c,'member',u,'service',svc,'before_minutes',att.minutes,
 'before_arrival',att.scene_arrived_at,'before_clear',att.scene_departed_at,'arrival',arr,'clear',dep,'minutes',mins));
 return jsonb_build_object('minutes',mins,'arrived_at',arr,'departed_at',dep);
end $$;

-- An officer-confirmed final clear cannot precede an explicitly saved member
-- departure. Dispatch-controlled imports remain independent.
create or replace function public.rj547_guard_final_clear()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.source='officer' and new.clear_at is not null and exists(
  select 1 from public.rj_call_attendance a where a.call_id=new.call_id and a.assignment='Scene'
   and a.rj547_manual_clear and a.scene_time_service=new.service and a.scene_departed_at>new.clear_at
 ) then raise exception 'Final service clear cannot precede a saved member clear time. Correct the individual time first.';end if;
 return new;
end $$;
drop trigger if exists rj547_guard_final_clear on public.rj_response_metrics;
create trigger rj547_guard_final_clear before insert or update of clear_at,source on public.rj_response_metrics
for each row execute function public.rj547_guard_final_clear();

revoke all on function public.rj547_scene_minutes(timestamptz,timestamptz),public.rj547_guard_final_clear(),public.rj547_save_member_clear(uuid,uuid,text,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.rj547_save_member_clear(uuid,uuid,text,timestamptz,jsonb) to authenticated;

do $$ begin
 if public.rj547_scene_minutes('2026-12-26 04:04-05','2026-12-26 04:20-05') is distinct from 16
 or public.rj547_scene_minutes('2026-12-26 04:13-05','2026-12-26 04:31-05') is distinct from 18
 or public.rj547_scene_minutes(null,'2026-12-26 04:20-05') is not null
 or public.rj547_scene_minutes('2026-12-26 04:21-05','2026-12-26 04:20-05') is not null
 then raise exception 'RC547 individual clear time self-test failed';end if;
end $$;

-- Store actual participation alongside existing pending/verified attendance.
alter table public.rj_call_submissions add column if not exists rj548_apparatus_id uuid references public.rj_apparatus(id) on delete set null;
alter table public.rj_call_submissions add column if not exists rj548_apparatus_label text;
alter table public.rj_call_submissions add column if not exists rj548_choice text;
alter table public.rj_call_attendance add column if not exists rj548_apparatus_id uuid references public.rj_apparatus(id) on delete set null;
alter table public.rj_call_attendance add column if not exists rj548_apparatus_label text;
create table if not exists public.rj548_unit_overrides(
 call_id uuid not null references public.rj_calls(id) on delete cascade,
 apparatus_id uuid not null references public.rj_apparatus(id) on delete cascade,
 responding_at timestamptz, scene_at timestamptz, clear_at timestamptz, available_at timestamptz,
 updated_at timestamptz not null default now(), updated_by uuid not null,
 primary key(call_id,apparatus_id)
);
alter table public.rj548_unit_overrides enable row level security;
revoke all on public.rj548_unit_overrides from public,anon,authenticated;

-- Derive exact identifiers from the department's inventory, not a hardcoded list.
create or replace function public.rj548_unit_ids(d uuid)
returns table(apparatus_id uuid,ident text) language sql stable security definer set search_path='' as $$
 with names as (
  select distinct a.id,public.rj541_radio_normalize(v) n
  from public.rj_apparatus a cross join lateral unnest(array[a.unit_number::text,a.name::text]) u(v)
  where a.department_id=d
 ), ids as (
  select id,n ident from names
  union all select id,(case substring(n from '^[A-Z]+')
   when 'ENGINE' then 'E' when 'TANKER' then 'T' when 'TENDER' then 'T'
   when 'RESCUE' then 'R' when 'LADDER' then 'L' when 'BRUSH' then 'B'
   when 'SQUAD' then 'S' when 'UTILITY' then 'U' end)||substring(n from '[0-9]+$')
  from names where n ~ '^(ENGINE|TANKER|TENDER|RESCUE|LADDER|BRUSH|SQUAD|UTILITY)[0-9]+$'
 ), unique_ids as (
  select ident from ids where ident ~ '^[A-Z]+[0-9]+$' group by ident having count(distinct id)=1
 )
 select distinct i.id,i.ident from ids i join unique_ids u on u.ident=i.ident
 where not exists(select 1 from public.memberships m cross join lateral public.rj541_callsigns(m.radio_id,m.radio_aliases) ri
 where m.department_id=d and m.status='active' and ri.ident=i.ident)
$$;

create or replace function public.rj548_unit_kind(v text)
returns text language sql immutable set search_path='' as $$
 select case when v ~* '\m(not|unable|request[[:alpha:]]*|needed|maybe|will[[:space:]]+be)\M' then null
 when v ~* '\m(in[[:space:]]+(qtrs|quarters)|back[[:space:]]+in[[:space:]]+(qtrs|quarters)|b[[:space:]]*/[[:space:]]*i[[:space:]]*/[[:space:]]*q|biq)\M' then 'available'
 else public.rj543_event_kind(v) end
$$;
create or replace function public.rj548_unit_log_events(c uuid)
returns table(svc text,at_time timestamptz,event_kind text,event_text text,log_line text,line_no bigint)
language plpgsql stable security definer set search_path='' as $$
declare x public.rj_calls%rowtype; i public.rj_dispatch_imports%rowtype; z text; localday date; prior time; clk time;
 raw record; m text[]; services text[]; own_tags text[]; roster_ids text[]; k text; stamp timestamp; t timestamptz;
begin
 select * into x from public.rj_calls where id=c;
 if not found or x.cancelled then return;end if;
 select * into i from public.rj_dispatch_imports where call_id=c and department_id=x.department_id;
 if not found then return;end if;
 select array_agg(s.service order by s.service) into services from public.rj542_services(c) s;
 if coalesce(cardinality(services),0)=0 then return;end if;
 select array_agg(distinct upper(split_part(a.v,' ',1))) into own_tags
 from unnest(array_append(coalesce(i.aliases,'{}'::text[]),i.incident_number)) a(v)
 where a.v ~ '^[A-Za-z0-9_-]+[[:space:]]';
 if i.agency ~ '^[A-Za-z0-9_-]+$' then own_tags:=array_append(coalesce(own_tags,'{}'::text[]),upper(i.agency));end if;
 select array_agg(distinct ids.ident) into roster_ids
 from (
  select ri.ident from public.memberships mm cross join lateral public.rj541_callsigns(mm.radio_id,mm.radio_aliases) ri
  where mm.department_id=x.department_id and mm.status='active'
  union select a.ident from public.rj546_apparatus_ids(x.department_id) a
 ) ids;
 z:=case when 'WORF'=any(own_tags) or 'WORM'=any(own_tags) then 'America/New_York' else public.rj542_zone(x.department_id) end;
 localday:=(x.started_at at time zone z)::date;prior:=(x.started_at at time zone z)::time;
 for raw in select l,ord from regexp_split_to_table(coalesce(i.narrative,''),E'\\r?\\n') with ordinality r(l,ord) loop
  m:=regexp_match(raw.l,'^[[:space:]]*([0-9]{1,2}):([0-9]{2})(:([0-9]{2}))?[[:space:]]+(.+)$');
  if m is null then continue;end if;
  if m[1]::integer>23 or m[2]::integer>59 or coalesce(m[4],'0')::integer>59 then continue;end if;
  clk:=make_time(m[1]::integer,m[2]::integer,coalesce(m[4],'0')::double precision);
  if clk<prior and prior-clk>interval '12 hours' then localday:=localday+1;end if;prior:=clk;
  stamp:=localday+clk;
  begin t:=public.rj542_local_time(to_char(stamp,'YYYY-MM-DD"T"HH24:MI:SS'),z);exception when others then continue;end;
  if t<x.started_at or t>x.started_at+interval '7 days' then continue;end if;
  event_text:=public.rj545_event_body(m[5]);
  svc:=public.rj545_event_service(event_text,own_tags,services,roster_ids);
  if svc is null then continue;end if;
  k:=public.rj548_unit_kind(event_text);if k is null then continue;end if;
  at_time:=t;event_kind:=k;log_line:=raw.l;line_no:=raw.ord;return next;
 end loop;
end $$;

-- One interval per apparatus. A missing departure is unknown until the
-- officer enters it; arriving again after departure requires officer review.
create or replace function public.rj548_units(c uuid)
returns table(apparatus_id uuid,label text,active boolean,responding_at timestamptz,scene_at timestamptz,clear_at timestamptz,available_at timestamptz,source text,minutes integer)
language sql stable security definer set search_path='' as $$
 with x as (select * from public.rj_calls where id=c and not cancelled),
 units as (select a.id,concat_ws(' · ',a.unit_number,a.name) label,coalesce(a.status,'')<>'Retired' active
 from x join public.rj_apparatus a on a.department_id=x.department_id
 where exists(select 1 from public.rj542_services(c) s where s.service='fire')),
 hits as (
 select distinct i.apparatus_id,e.at_time,e.event_kind
 from x cross join lateral public.rj548_unit_log_events(c) e
 cross join lateral public.rj548_unit_ids(x.department_id) i
 where e.svc='fire' and public.rj543_has_radio(e.event_text,i.ident)
 ), bounds as (
 select h.apparatus_id,min(h.at_time) filter(where h.event_kind='responding') resp,
 min(h.at_time) filter(where h.event_kind='scene') scene,
 max(h.at_time) filter(where h.event_kind='scene') last_scene,
 min(h.at_time) filter(where h.event_kind='departed') first_departure,
 max(h.at_time) filter(where h.event_kind='departed') departure,
 max(h.at_time) filter(where h.event_kind='available') available
 from hits h group by h.apparatus_id
 ), merged as (
 select u.id,u.label,u.active,
  case when o.call_id is not null then o.responding_at else b.resp end responding_at,
  case when o.call_id is not null then o.scene_at else b.scene end scene_at,
  case when o.call_id is not null then o.clear_at
       when b.scene is not null and b.departure>=b.last_scene and b.first_departure>=b.last_scene then b.departure end clear_at,
  case when o.call_id is not null then o.available_at
       when b.available>=coalesce(b.departure,b.last_scene,b.resp,b.available) then b.available end available_at,
  case when o.call_id is not null then 'officer' else 'dispatch' end source
 from units u left join bounds b on b.apparatus_id=u.id
 left join public.rj548_unit_overrides o on o.call_id=c and o.apparatus_id=u.id
 )
 select m.id,m.label,m.active,m.responding_at,m.scene_at,m.clear_at,m.available_at,m.source,
 public.rj547_scene_minutes(m.scene_at,m.clear_at)
 from merged m order by m.label,m.id
$$;

-- Member-facing list is inventory only, with the existing membership check.
create or replace function public.rj548_member_options(c uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare x public.rj_calls%rowtype; fire boolean; ems boolean; units jsonb;
begin
 select * into x from public.rj_calls where id=c and not cancelled;
 if not found or auth.uid() is null or not exists(select 1 from public.memberships m
 where m.department_id=x.department_id and m.user_id=auth.uid() and m.status='active')
 then raise exception 'Incident unavailable for your membership';end if;
 select coalesce(bool_or(s.service='fire'),false),coalesce(bool_or(s.service='ems'),false) into fire,ems from public.rj542_services(c) s;
 select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'label',concat_ws(' · ',a.unit_number,a.name)) order by a.unit_number,a.name),'[]'::jsonb)
 into units from public.rj_apparatus a where a.department_id=x.department_id and coalesce(a.status,'')<>'Retired' and fire;
 return jsonb_build_object('fire',fire,'ems',ems,'units',units);
end $$;

-- Reuse the established QR token and attendance submission validation.
-- The old RPC may have either UUID or text token depending on the install.
create or replace function public.rj548_submit(c uuid,choice text,t text)
returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; aid uuid; label text; assignment text;
begin
 select * into x from public.rj_calls where id=c and not cancelled for update;
 if not found or auth.uid() is null or not exists(select 1 from public.memberships m
 where m.department_id=x.department_id and m.user_id=auth.uid() and m.status='active')
 or not exists(select 1 from public.rj542_services(c) s where s.service='fire') then raise exception 'Fire incident unavailable for your membership';end if;
 if choice='station' then assignment:='Station';
 elsif choice='direct' then assignment:='Scene';
 else
  begin aid:=choice::uuid;exception when others then raise exception 'Select an apparatus, Station, or Direct to scene';end;
  select concat_ws(' · ',a.unit_number,a.name) into label from public.rj_apparatus a
  where a.id=aid and a.department_id=x.department_id and coalesce(a.status,'')<>'Retired';
  if not found then raise exception 'Apparatus unavailable';end if;
  assignment:='Scene';
 end if;
 if to_regprocedure('public.rj_call_submit(uuid,text,integer,uuid)') is not null then
  perform public.rj_call_submit(c,assignment,null::integer,t::uuid);
 elsif to_regprocedure('public.rj_call_submit(uuid,text,integer,text)') is not null then
  perform public.rj_call_submit(c,assignment,null::integer,t);
 else raise exception 'Existing QR submission procedure unavailable';end if;
 update public.rj_call_submissions s set rj548_apparatus_id=aid,rj548_apparatus_label=label,rj548_choice=case when aid is not null then 'apparatus' else choice end
 where s.call_id=c and s.user_id=auth.uid() and s.status='pending';
 if not found then raise exception 'No pending attendance submission; ask an officer to correct verified attendance';end if;
end $$;

-- Persist inherited exact times without changing any other member or service
-- metrics; ordinary attendance edits and individual overrides remain possible.
create or replace function public.rj548_apply_crew(c uuid,u uuid,aid uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; a public.rj_call_attendance%rowtype; q record; n integer;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or x.cancelled or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true then raise exception 'Incident unavailable or officer permission required';end if;
 select * into a from public.rj_call_attendance z where z.call_id=c and z.user_id=u and z.department_id=x.department_id for update;
 if not found or a.assignment<>'Scene' then raise exception 'Verify scene attendance first';end if;
 if a.rj547_manual_clear then raise exception 'Individual clear override exists; use ordinary attendance correction before changing crew assignment';end if;
 select * into q from public.rj548_units(c) z where z.apparatus_id=aid;
 if not found then raise exception 'Apparatus unavailable for this fire incident';end if;
 n:=q.minutes;
 if a.rj548_apparatus_id is not distinct from aid and a.rj548_apparatus_label is not distinct from q.label
 and a.minutes is not distinct from n and a.scene_arrived_at is not distinct from q.scene_at and a.scene_departed_at is not distinct from q.clear_at then return 0;end if;
 perform public.rj_record_call(c,u,'Scene',n,false);
 update public.rj_call_attendance z set rj548_apparatus_id=aid,rj548_apparatus_label=q.label,
   scene_arrived_at=q.scene_at,scene_departed_at=q.clear_at,scene_time_service='fire',
   rj544_time_basis=case when n is not null then 'scene' end
 where z.call_id=c and z.user_id=u and z.department_id=x.department_id;
 insert into public.audit_log(department_id,actor,action,detail)
 values(x.department_id,auth.uid(),'apparatus crew attendance reconciled',
 jsonb_build_object('call',c,'member',u,'apparatus',aid,'before_minutes',a.minutes,'minutes',n));
 return 1;
end $$;

create or replace function public.rj548_refresh_crew(c uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; r record; n integer:=0;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or x.cancelled or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true then return 0;end if;
 for r in select a.user_id,a.rj548_apparatus_id from public.rj_call_attendance a
 join public.memberships m on m.department_id=x.department_id and m.user_id=a.user_id and m.status='active'
 where a.call_id=c and a.department_id=x.department_id and a.assignment='Scene' and a.rj548_apparatus_id is not null and not a.rj547_manual_clear
 order by a.user_id loop
  n:=n+public.rj548_apply_crew(c,r.user_id,r.rj548_apparatus_id);
 end loop;
 return n;
end $$;

-- Officer edits one unit once; all verified assigned crew are synchronized.
create or replace function public.rj548_save_unit(c uuid,aid uuid,p jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; q record; z text; resp timestamptz; arr timestamptz; dep timestamptz; avail timestamptz;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or x.cancelled or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true then raise exception 'Incident unavailable or officer permission required';end if;
 select * into q from public.rj548_units(c) u where u.apparatus_id=aid;
 if not found then raise exception 'Apparatus unavailable';end if;
 z:=public.rj542_zone(x.department_id);
 if p->>'timezone' is distinct from z then raise exception 'Department time zone changed; reopen attendance';end if;
 resp:=public.rj542_local_time(p->>'responding_at',z);arr:=public.rj542_local_time(p->>'scene_at',z);
 dep:=public.rj542_local_time(p->>'clear_at',z);avail:=public.rj542_local_time(p->>'available_at',z);
 if least(resp,arr,dep,avail)<x.started_at or greatest(resp,arr,dep,avail)>x.started_at+interval '7 days'
 or arr<resp or dep<arr or avail<dep or avail<arr or dep<resp or avail<resp then raise exception 'Check apparatus time order';end if;
 insert into public.rj548_unit_overrides(call_id,apparatus_id,responding_at,scene_at,clear_at,available_at,updated_by)
 values(c,aid,resp,arr,dep,avail,auth.uid()) on conflict(call_id,apparatus_id) do update
 set responding_at=excluded.responding_at,scene_at=excluded.scene_at,clear_at=excluded.clear_at,available_at=excluded.available_at,updated_at=now(),updated_by=auth.uid();
 insert into public.audit_log(department_id,actor,action,detail)
 values(x.department_id,auth.uid(),'apparatus times corrected',jsonb_build_object('call',c,'apparatus',aid,'responding_at',resp,'scene_at',arr,'clear_at',dep,'available_at',avail));
 return public.rj548_refresh_crew(c);
end $$;
create or replace function public.rj542_reset_scene_times()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.assignment is distinct from old.assignment or new.minutes is distinct from old.minutes
    or new.recorded_at is distinct from old.recorded_at then
  new.scene_arrived_at:=null;new.scene_departed_at:=null;new.scene_time_service:=null;new.rj544_time_basis:=null;new.rj547_manual_clear:=false;new.rj548_apparatus_id:=null;new.rj548_apparatus_label:=null;
 end if;
 return new;
end $$;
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
    and not a.rj547_manual_clear and a.rj548_apparatus_label is null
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
  -- Personal clears may only be changed in the dedicated member editor.
  if att.rj547_manual_clear or att.rj548_apparatus_label is not null then continue;end if;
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
create or replace function public.rj545_repair_estimates(c uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; m public.rj_response_metrics%rowtype; svc text; eligible uuid[]; excluded uuid[];
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or x.cancelled or x.rj544_clear_confirmed_at is null or auth.uid() is null
    or public.rj_call_manage(x.department_id) is distinct from true then return 0;end if;
 if (select count(*) from public.rj542_services(c))<>1 then return 0;end if;
 select s.service into svc from public.rj542_services(c) s;
 select * into m from public.rj_response_metrics where call_id=c and service=svc;
 if not found or m.source is distinct from 'officer' or m.clear_at is null or m.clear_at is distinct from x.ended_at
    or m.response_status in ('no_response','cancelled') then return 0;end if;
 select array_agg(a.user_id) into eligible
 from public.rj_call_attendance a
 join public.memberships mm on mm.department_id=x.department_id and mm.user_id=a.user_id and mm.status='active'
 join public.rj543_radio_timeline t on t.call_id=a.call_id and t.user_id=a.user_id and t.service=svc
 where a.call_id=c and a.department_id=x.department_id and a.assignment='Scene'
   and a.rj548_apparatus_label is null and a.scene_arrived_at is null and a.scene_departed_at is null
   and (a.scene_time_service is null or a.scene_time_service=svc)
   and (a.rj544_time_basis in ('incident_window','response_signon') or (a.rj544_time_basis is null and a.minutes is null))
   and t.scene_at>=m.dispatched_at and (m.scene_at is null or t.scene_at>=m.scene_at)
   and t.scene_at<=least(m.clear_at,coalesce(t.departed_at,m.clear_at));
 if coalesce(cardinality(eligible),0)=0 then return 0;end if;
 select array_agg(a.user_id) into excluded from public.rj_call_attendance a
 where a.call_id=c and not(a.user_id=any(eligible));
 return public.rj544_repair_verified(c,svc,m.clear_at,coalesce(excluded,'{}'::uuid[]));
end $$;
create or replace function public.rj547_save_member_clear(c uuid,u uuid,svc text,expected timestamptz,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; att public.rj_call_attendance%rowtype;
 m public.rj_response_metrics%rowtype; rt public.rj543_radio_timeline%rowtype;
 z text; arr timestamptz; dep timestamptz; disp timestamptz; mins integer;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or x.cancelled or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true then
  raise exception 'Incident unavailable or officer permission required';end if;
 if svc is null or not exists(select 1 from public.rj542_services(c) s where s.service=svc) then raise exception 'Select the member’s response service';end if;
 if not exists(select 1 from public.memberships mm where mm.department_id=x.department_id and mm.user_id=u and mm.status='active') then raise exception 'Select an active department member';end if;
 select * into att from public.rj_call_attendance a where a.call_id=c and a.user_id=u and a.department_id=x.department_id for update;
 if not found or att.assignment<>'Scene' or att.recorded_at is distinct from expected then raise exception 'Verified attendance changed; reopen Manage attendance';end if;
 if att.scene_time_service is not null and att.scene_time_service<>svc then raise exception 'This attendance is already assigned to another service. Correct that assignment before changing personal times.';end if;
 select * into m from public.rj_response_metrics rm where rm.call_id=c and rm.service=svc;
 if m.response_status in ('no_response','cancelled') then raise exception 'Confirm the service response status before entering scene times';end if;
 select * into rt from public.rj543_radio_timeline t where t.call_id=c and t.user_id=u and t.service=svc;
 z:=public.rj542_zone(x.department_id);
 if jsonb_typeof(p) is distinct from 'object' or p->>'timezone' is distinct from z then raise exception 'Department time zone changed; reopen Manage attendance';end if;
 disp:=coalesce(m.dispatched_at,x.started_at);
 arr:=coalesce(public.rj542_local_time(p->>'arrived_at',z),att.scene_arrived_at,rt.scene_at);
 dep:=public.rj542_local_time(p->>'departed_at',z);
 if dep is null then raise exception 'Enter the actual individual clear time';end if;
 if dep<disp or dep>disp+interval '7 days' or (arr is not null and (arr<disp or arr>dep))
 or (m.scene_at is not null and (dep<m.scene_at or (arr is not null and arr<m.scene_at))) then
  raise exception 'Check that arrival and clear follow dispatch and that clear follows arrival';end if;
 if m.clear_at is not null and dep>m.clear_at then raise exception 'Member clear is after the recorded service-wide all-clear. Correct the incident all-clear first.';end if;
 mins:=public.rj547_scene_minutes(arr,dep);
 perform public.rj_record_call(c,u,'Scene',mins,false);
 update public.rj_call_attendance a
  set scene_arrived_at=arr,scene_departed_at=dep,scene_time_service=svc,
      rj544_time_basis=case when mins is not null then 'scene' end,rj547_manual_clear=true,rj548_apparatus_id=att.rj548_apparatus_id,rj548_apparatus_label=att.rj548_apparatus_label
 where a.call_id=c and a.user_id=u and a.department_id=x.department_id;
 insert into public.audit_log(department_id,actor,action,detail)
 values(x.department_id,auth.uid(),'individual member clear corrected',
 jsonb_build_object('call',c,'member',u,'service',svc,'before_minutes',att.minutes,
 'before_arrival',att.scene_arrived_at,'before_clear',att.scene_departed_at,'arrival',arr,'clear',dep,'minutes',mins));
 return jsonb_build_object('minutes',mins,'arrived_at',arr,'departed_at',dep);
end $$;
create or replace function public.rj543_approve_pending(c uuid,u uuid)
returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; sub public.rj_call_submissions%rowtype; r record; mins integer; dep timestamptz;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or x.cancelled or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true then raise exception 'Incident unavailable or officer permission required';end if;
 select * into sub from public.rj_call_submissions where call_id=c and user_id=u and status='pending' for update;
 if not found or exists(select 1 from public.rj_call_attendance a where a.call_id=c and a.user_id=u) then raise exception 'No unrecorded pending submission';end if;
 if sub.rj548_apparatus_label is not null then
  if sub.rj548_apparatus_id is null then raise exception 'Assigned apparatus is no longer available; review attendance';end if;
  if u=auth.uid() then perform public.rj_approve_own_call(c);else perform public.rj_call_review(c,u,true);end if;
  perform public.rj548_apply_crew(c,u,sub.rj548_apparatus_id);
  return;
 end if;
 if sub.assignment='Scene' and sub.minutes is null then
  perform public.rj543_refresh_radio(c);
  select count(*) as n,min(t.service) service,min(t.scene_at) scene_at,min(t.departed_at) departed_at,min(m.clear_at) clear_at into r
  from public.rj543_radio_timeline t left join public.rj_response_metrics m on m.call_id=t.call_id and m.service=t.service
  where t.call_id=c and t.user_id=u and t.scene_at is not null and coalesce(m.response_status,'undetermined') not in ('no_response','cancelled');
  dep:=coalesce(r.departed_at,r.clear_at);
  if r.n=1 and r.scene_at is not null and dep>=r.scene_at and dep<=r.scene_at+interval '7 days'
    and (r.clear_at is null or r.departed_at is null or r.departed_at<=r.clear_at) then
   mins:=round(extract(epoch from (dep-r.scene_at))/60)::integer;
   update public.rj_call_submissions set minutes=mins where call_id=c and user_id=u and status='pending' and minutes is null;
  end if;
 end if;
 -- Use the established approval procedures, including the self-approval path.
 if u=auth.uid() then perform public.rj_approve_own_call(c);else perform public.rj_call_review(c,u,true);end if;
 if mins is not null then
  update public.rj_call_attendance set scene_arrived_at=r.scene_at,scene_departed_at=dep,scene_time_service=r.service
  where call_id=c and user_id=u and assignment='Scene' and minutes=mins;
 end if;
end $$;
create or replace function public.rj543_timing_workspace(c uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d uuid; data jsonb; radio jsonb;
begin
 select department_id into d from public.rj_calls where id=c;
 if not found or auth.uid() is null or public.rj_call_manage(d) is distinct from true then raise exception 'Incident unavailable or officer permission required';end if;
 perform public.rj543_refresh_radio(c);
 perform public.rj545_repair_estimates(c);
 perform public.rj548_refresh_crew(c);
 data:=public.rj542_timing_workspace(c);
 select coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object('name',public.rj_identity(d,t.user_id)) order by t.service,t.responding_at,t.scene_at,t.user_id),'[]'::jsonb)
 into radio from public.rj543_radio_timeline t where t.call_id=c;
 return data||jsonb_build_object('radio',radio,'units',coalesce((select jsonb_agg(to_jsonb(q)) from public.rj548_units(c) q),'[]'::jsonb));
end $$;
create or replace function public.rj_sync_radio_attendance(c uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare d uuid; report jsonb; r record; n integer:=0; inserted integer; has_dept boolean; mins integer;
begin
 if auth.uid() is null then raise exception 'Sign-in required';end if;
 select department_id into d from public.rj_calls where id=c and not coalesce(cancelled,false);
 if d is null then return 0;end if;
 if not exists(select 1 from public.memberships m where m.department_id=d and m.user_id=auth.uid() and m.status='active' and (m.role='admin' or exists(select 1 from public.rj_officer_permissions p where p.department_id=d and p.user_id=auth.uid() and p.permission='attendance'))) then raise exception 'Attendance permission required';end if;
 perform pg_advisory_xact_lock(hashtextextended(c::text,498));
 report:=public.rj_dispatch_details(c);
 if report is null then return 0;end if;
 perform public.rj543_refresh_radio(c);
 perform public.rj545_repair_estimates(c);
 perform public.rj548_refresh_crew(c);
 select exists(select 1 from information_schema.columns where table_schema='public' and table_name='rj_call_submissions' and column_name='department_id') into has_dept;
 for r in
  with candidates as (
   select x.user_id,x.assignment from jsonb_to_recordset(report->'candidates') as x(user_id uuid,assignment text) where x.assignment is not null
   union all select t.user_id,'Scene'::text from public.rj543_radio_timeline t where t.call_id=c and t.scene_at is not null
  ), grouped as (
   select q.user_id,case when bool_or(q.assignment='Scene') then 'Scene' when bool_or(q.assignment='Station') then 'Station' else 'Standby' end assignment
   from candidates q group by q.user_id
  )
  select g.user_id,g.assignment,t.scene_at,t.departed_at,t.clear_at,t.service_count
  from grouped g left join lateral (
   select min(rt.scene_at) scene_at,min(rt.departed_at) departed_at,min(m.clear_at) clear_at,count(*) service_count
   from public.rj543_radio_timeline rt left join public.rj_response_metrics m on m.call_id=rt.call_id and m.service=rt.service
   where rt.call_id=c and rt.user_id=g.user_id and rt.scene_at is not null
  ) t on true
 loop
  if exists(select 1 from public.rj_call_attendance a where a.call_id=c and a.user_id=r.user_id) or exists(select 1 from public.rj_call_submissions s where s.call_id=c and s.user_id=r.user_id) then continue;end if;
  mins:=null;
  if r.assignment='Scene' and r.service_count=1 and r.scene_at is not null
    and coalesce(r.departed_at,r.clear_at)>=r.scene_at
    and (r.clear_at is null or r.departed_at is null or r.departed_at<=r.clear_at)
    and coalesce(r.departed_at,r.clear_at)<=r.scene_at+interval '7 days' then
   mins:=round(extract(epoch from (coalesce(r.departed_at,r.clear_at)-r.scene_at))/60)::integer;
  end if;
  if has_dept then
   execute format('insert into public.rj_call_submissions(call_id,user_id,department_id,assignment,minutes,status) values ($1,$2,$3,%L,$4,%L) on conflict do nothing',r.assignment,'pending') using c,r.user_id,d,mins;
  else
   execute format('insert into public.rj_call_submissions(call_id,user_id,assignment,minutes,status) values ($1,$2,%L,$3,%L) on conflict do nothing',r.assignment,'pending') using c,r.user_id,mins;
  end if;
  get diagnostics inserted=row_count;n:=n+inserted;
 end loop;
 return n;
end $$;

revoke all on function public.rj548_unit_ids(uuid),public.rj548_unit_kind(text),public.rj548_unit_log_events(uuid),public.rj548_units(uuid),public.rj548_refresh_crew(uuid),public.rj548_apply_crew(uuid,uuid,uuid),public.rj548_save_unit(uuid,uuid,jsonb),public.rj548_member_options(uuid),public.rj548_submit(uuid,text,text),public.rj543_approve_pending(uuid,uuid) from public,anon,authenticated;
grant execute on function public.rj548_apply_crew(uuid,uuid,uuid),public.rj548_save_unit(uuid,uuid,jsonb),public.rj548_member_options(uuid),public.rj548_submit(uuid,text,text),public.rj543_approve_pending(uuid,uuid) to authenticated;
do $$ begin
 if to_regprocedure('public.rj_call_submit(uuid,text,integer,uuid)') is null and to_regprocedure('public.rj_call_submit(uuid,text,integer,text)') is null then raise exception 'RC548 requires the existing QR attendance submission procedure';end if;
 if public.rj548_unit_kind('WORF E1 on scene') is distinct from 'scene'
 or public.rj548_unit_kind('DISP E1 c/r') is distinct from 'departed'
 or public.rj548_unit_kind('WORF E1 in service / in qtrs') is distinct from 'available'
 or public.rj548_unit_kind('WORF E1 not on scene') is not null
 or public.rj547_scene_minutes('2026-12-26 10:08-05','2026-12-26 10:45-05') is distinct from 37
 then raise exception 'RC548 apparatus timing self-test failed';end if;
end $$;
notify pgrst,'reload schema';
commit;
select 'RC548 apparatus QR attendance installed' as status;
