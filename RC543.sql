-- ReadyJake RC543 — automatic multi-person radio timelines and simple all-clear entry.
-- Apply after RC542. Existing verified attendance and officer-corrected metrics are retained.
begin;
set local lock_timeout='10s';

create table if not exists public.rj543_radio_timeline (
 call_id uuid not null references public.rj_calls(id) on delete cascade,
 service text not null check(service in ('fire','ems')),
 user_id uuid not null references public.profiles(id),
 responding_at timestamptz,
 scene_at timestamptz,
 departed_at timestamptz,
 responding_line text,
 scene_line text,
 departed_line text,
 primary key(call_id,service,user_id)
);
alter table public.rj543_radio_timeline enable row level security;
revoke all on public.rj543_radio_timeline from public,anon,authenticated;
create table if not exists public.rj543_scan_state (
 call_id uuid primary key references public.rj_calls(id) on delete cascade,
 fingerprint text not null
);
alter table public.rj543_scan_state enable row level security;
revoke all on public.rj543_scan_state from public,anon,authenticated;


-- Only a single, affirmative status on a line is attributed to every listed
-- callsign. Mixed statuses, requests and negations require human review.
create or replace function public.rj543_event_kind(v text)
returns text language plpgsql immutable set search_path='' as $$
declare resp boolean; scene boolean; dep boolean;
begin
 if v is null or v ~* '\m(not|unable|cancel[[:alpha:]]*|request[[:alpha:]]*|needed|no[[:space:]]+response|did[[:space:]]+not|will[[:space:]]+be|maybe)\M' then return null; end if;
 resp:=v ~* '\m(responding|responded|resp|en[[:space:]-]*route|sign(ed)?[[:space:]-]*on)\M';
 scene:=v ~* '\m(on[[:space:]-]*scene|o[[:space:]]*/[[:space:]]*s)\M';
 dep:=v ~* '\m(c[[:space:]]*/[[:space:]]*r|clear(ed)?[[:space:]]+(of[[:space:]]+)?scene|clear[[:space:]]+(and[[:space:]]+)?returning|returning)\M';
 if resp::integer+scene::integer+dep::integer<>1 then return null;end if;
 return case when resp then 'responding' when scene then 'scene' when dep then 'departed' end;
end $$;

create or replace function public.rj543_has_radio(v text,ident text)
returns boolean language sql immutable set search_path='' as $$
 select coalesce(ident ~ '^[A-Z]+[0-9]+$' and upper(v) ~ ('(^|[^A-Z0-9])'||substring(ident from '^[A-Z]+')||'[[:blank:]-]*'||substring(ident from '[0-9]+$')||'([^A-Z0-9]|$)'),false)
$$;

-- Extract the timestamped events for the imported department's service(s).
-- Capital Dispatch WORF/WORM is Eastern; other departments use configured local zone.
create or replace function public.rj543_log_events(c uuid)
returns table(svc text,at_time timestamptz,event_kind text,event_text text,log_line text,line_no bigint)
language plpgsql stable security definer set search_path='' as $$
declare x public.rj_calls%rowtype; i public.rj_dispatch_imports%rowtype; z text; localday date; prior time; clk time;
 raw record; m text[]; tag text; services text[]; own_tags text[]; k text; stamp timestamp; t timestamptz;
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
  event_text:=btrim(m[5]);tag:=upper(substring(event_text from '^([A-Za-z0-9_-]+)(?=[:[:space:]])'));
  svc:=null;
  if tag='WORF' and 'WORF'=any(own_tags) and 'fire'=any(services) then svc:='fire';
  elsif tag='WORM' and 'WORM'=any(own_tags) and 'ems'=any(services) then svc:='ems';
  elsif tag=any(own_tags) and cardinality(services)=1 then svc:=services[1];
  -- Untagged lines that actually begin with a personnel callsign are
  -- accepted only on a single-service incident. Other agency lines aren't.
  elsif cardinality(services)=1 and exists(
   select 1 from public.memberships mm cross join lateral public.rj541_callsigns(mm.radio_id,mm.radio_aliases) ids
   where mm.department_id=x.department_id and mm.status='active'
   and upper(event_text) ~ ('^'||substring(ids.ident from '^[A-Z]+')||'[[:blank:]-]*'||substring(ids.ident from '[0-9]+$')||'([^A-Z0-9]|$)')
  ) then svc:=services[1];end if;
  if svc is null then continue;end if;
  k:=public.rj543_event_kind(event_text);if k is null then continue;end if;
  at_time:=t;event_kind:=k;log_line:=raw.l;line_no:=raw.ord;return next;
 end loop;
end $$;

create or replace function public.rj543_compute_radio(c uuid)
returns table(service text,user_id uuid,responding_at timestamptz,scene_at timestamptz,departed_at timestamptz,responding_line text,scene_line text,departed_line text)
language sql stable security definer set search_path='' as $$
 with ids as (
  select m.user_id,ri.ident from public.rj_calls x join public.memberships m on m.department_id=x.department_id and m.status='active'
  cross join lateral public.rj541_callsigns(m.radio_id,m.radio_aliases) ri where x.id=c
 ), unique_ids as (select ident from ids group by ident having count(*)=1),
 hits as (
  select distinct e.svc,i.user_id,e.at_time,e.event_kind,e.log_line,e.line_no
  from public.rj543_log_events(c) e cross join ids i join unique_ids u on u.ident=i.ident
  where public.rj543_has_radio(e.event_text,i.ident)
 ), starts as (
  select h.svc,h.user_id,min(h.at_time) filter(where h.event_kind='responding') responding_at,min(h.at_time) filter(where h.event_kind='scene') scene_at
  from hits h group by h.svc,h.user_id
 )
 select s.svc,s.user_id,s.responding_at,s.scene_at,
  min(h.at_time) filter(where h.event_kind='departed' and h.at_time>=coalesce(s.scene_at,s.responding_at,h.at_time)),
  (array_agg(h.log_line order by h.at_time,h.line_no) filter(where h.event_kind='responding'))[1],
  (array_agg(h.log_line order by h.at_time,h.line_no) filter(where h.event_kind='scene'))[1],
  (array_agg(h.log_line order by h.at_time,h.line_no) filter(where h.event_kind='departed' and h.at_time>=coalesce(s.scene_at,s.responding_at,h.at_time)))[1]
 from starts s join hits h on h.svc=s.svc and h.user_id=s.user_id
 group by s.svc,s.user_id,s.responding_at,s.scene_at
$$;

-- Rebuild the derived radio snapshot; no attendance rows are created/approved here.
-- The existing service analytics are extended only for dispatch-controlled rows.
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
 scan_hash:=md5(concat_ws('|','RC543',x.started_at::text,x.cancelled::text,x.call_category,x.dispatch_category,public.rj542_zone(x.department_id),dispatch_sig,roster_sig));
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
end $$;

create or replace function public.rj543_import_capture()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 begin perform 1 from public.rj_calls where id=new.call_id for update;delete from public.rj543_scan_state where call_id=new.call_id;perform public.rj543_refresh_radio(new.call_id);exception when others then raise warning 'Radio timeline scan failed for call % (SQLSTATE %)',new.call_id,sqlstate;end;
 return new;
end $$;
drop trigger if exists rjzz543_radio_capture on public.rj_dispatch_imports;
-- Alphabetically after existing dispatch classification/metrics triggers.
create trigger rjzz543_radio_capture after insert or update on public.rj_dispatch_imports
for each row execute function public.rj543_import_capture();

-- Preserve RC541 pending-review workflow. Add affirmative parsed O/S and
-- grouped arrivals even when the older narrative matcher lacks the abbreviation.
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
revoke all on function public.rj_sync_radio_attendance(uuid) from public,anon,authenticated;
grant execute on function public.rj_sync_radio_attendance(uuid) to authenticated;

create or replace function public.rj543_approve_pending(c uuid,u uuid)
returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; sub public.rj_call_submissions%rowtype; r record; mins integer; dep timestamptz;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or x.cancelled or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true then raise exception 'Incident unavailable or officer permission required';end if;
 select * into sub from public.rj_call_submissions where call_id=c and user_id=u and status='pending' for update;
 if not found or exists(select 1 from public.rj_call_attendance a where a.call_id=c and a.user_id=u) then raise exception 'No unrecorded pending submission';end if;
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
revoke all on function public.rj543_approve_pending(uuid,uuid) from public,anon,authenticated;
grant execute on function public.rj543_approve_pending(uuid,uuid) to authenticated;

create or replace function public.rj543_timing_workspace(c uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d uuid; data jsonb; radio jsonb;
begin
 select department_id into d from public.rj_calls where id=c;
 if not found or auth.uid() is null or public.rj_call_manage(d) is distinct from true then raise exception 'Incident unavailable or officer permission required';end if;
 perform public.rj543_refresh_radio(c);
 data:=public.rj542_timing_workspace(c);
 select coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object('name',public.rj_identity(d,t.user_id)) order by t.service,t.responding_at,t.scene_at,t.user_id),'[]'::jsonb)
 into radio from public.rj543_radio_timeline t where t.call_id=c;
 return data||jsonb_build_object('radio',radio);
end $$;

revoke all on function public.rj543_event_kind(text),public.rj543_has_radio(text,text),public.rj543_log_events(uuid),public.rj543_compute_radio(uuid),public.rj543_refresh_radio(uuid),public.rj543_import_capture(),public.rj543_timing_workspace(uuid) from public,anon,authenticated;
grant execute on function public.rj543_timing_workspace(uuid) to authenticated;

-- Migration-time sanity checks; a failed assertion prevents deployment.
do $$ begin
 if public.rj543_event_kind('WORM: P14 and P11 responding') is distinct from 'responding'
 or public.rj543_event_kind('WORM: P14, P11 on scene') is distinct from 'scene'
 or public.rj543_event_kind('WORM: F1 C/R') is distinct from 'departed'
 or public.rj543_event_kind('WORM: P14 not responding') is not null
 or public.rj543_event_kind('WORM: P14 responding P11 on scene') is not null
 or not public.rj543_has_radio('WORM: P14 and P11 responding','P14')
 or not public.rj543_has_radio('WORM: P14 and P11 responding','P11')
 or public.rj543_has_radio('WORM: P14 and P11 responding','P1')
 or not public.rj543_has_radio('WORM: F-1 on scene','F1') then
  raise exception 'RC543 radio parser self-test failed';
 end if;
end $$;
-- Backfill recent imported incidents; older ones are scanned when opened.
do $$ declare v uuid;begin
 for v in select i.call_id from public.rj_dispatch_imports i join public.rj_calls c on c.id=i.call_id
 where c.started_at>=now()-interval '365 days' order by c.started_at desc limit 500 loop
  begin perform public.rj543_refresh_radio(v);exception when others then raise warning 'RC543 backfill scan failed for call % (SQLSTATE %)',v,sqlstate;end;
 end loop;
end $$;
notify pgrst,'reload schema';
commit;
