-- ReadyJake RC546: first arrival to final service-wide clear.
-- Apply after RC545. Preserve officer corrections and verified attendance.
begin;
set local lock_timeout='10s';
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

notify pgrst,'reload schema';
commit;
