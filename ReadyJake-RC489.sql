begin;
-- RC489: install once after the working dedicated-listener migration.
-- Existing listener authorization is retained, not replaced with an officer account.
do $$ begin
 if to_regprocedure('public.rj_listener_import(uuid,jsonb)') is null
 or to_regprocedure('public.rj_station_board(uuid)') is null
 or to_regprocedure('public.rj_station_publish(uuid,uuid)') is null
 or to_regprocedure('public.rj_is_listener(uuid)') is null then
  raise exception 'Missing existing ReadyJake station/listener RPCs';
 end if;
 -- Resolve the deployed column names before replacing any RPC.
 perform id,department_id,secret,revoked,call_id,event_kind,event_id from public.rj_station_displays where false;
 perform call_id,token,expires_at from public.rj_call_codes where false;
 perform id,department_id,kind,incident_number,started_at,cancelled,call_category,dispatch_category from public.rj_calls where false;
end $$;
create table if not exists public.rj_station_qr_settings(
 department_id uuid primary key references public.departments(id) on delete cascade,
 minutes integer not null default 60 check(minutes between 15 and 240)
);
create table if not exists public.rj_station_incident_qrs(
 call_id uuid primary key references public.rj_calls(id) on delete cascade,
 department_id uuid not null references public.departments(id) on delete cascade,
 published_at timestamptz not null,
 expires_at timestamptz not null check(expires_at>published_at)
);
create index if not exists rj_station_incident_qrs_dept_exp on public.rj_station_incident_qrs(department_id,expires_at);
alter table public.rj_station_qr_settings enable row level security;
alter table public.rj_station_incident_qrs enable row level security;
revoke all on public.rj_station_qr_settings,public.rj_station_incident_qrs from public,anon,authenticated;

-- Officer-only duration settings. Applies to future publications/republications.
create or replace function public.rj_station_qr_duration(d uuid,m integer default null)
returns integer language plpgsql security definer set search_path='' as $$
declare result integer;
begin
 if auth.uid() is null or public.rj_call_manage(d) is distinct from true then raise exception 'Not authorized';end if;
 if m is not null then
  if m not between 15 and 240 then raise exception 'Choose 15–240 minutes';end if;
  insert into public.rj_station_qr_settings(department_id,minutes) values(d,m)
  on conflict(department_id) do update set minutes=excluded.minutes;
 end if;
 select minutes into result from public.rj_station_qr_settings where department_id=d;
 return coalesce(result,60);
end $$;

-- Internal helper. Only called after the existing authorized publish succeeds.
create or replace function public.rj_station_queue_internal(d uuid,c uuid)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare duration integer; published timestamptz:=clock_timestamp(); until_at timestamptz;
begin
 if not exists(select 1 from public.rj_calls x where x.id=c and x.department_id=d and not x.cancelled) then raise exception 'Incident unavailable';end if;
 select minutes into duration from public.rj_station_qr_settings where department_id=d;
 until_at:=published+make_interval(mins=>coalesce(duration,60));
 -- Existing publish opened a valid attendance token. Set the server-side expiry.
 update public.rj_call_codes set expires_at=until_at where call_id=c and expires_at>published;
 if not found then raise exception 'No active attendance token';end if;
 delete from public.rj_station_incident_qrs where department_id=d and expires_at<=published;
 insert into public.rj_station_incident_qrs(call_id,department_id,published_at,expires_at)
 values(c,d,published,until_at) on conflict(call_id) do update
 set department_id=excluded.department_id,published_at=excluded.published_at,expires_at=excluded.expires_at;
 return until_at;
end $$;

-- Snapshot existing event publications before the legacy single-slot call publish.
-- Lock only this department's screens so concurrent event changes are not lost.
create or replace function public.rj_station_event_snapshot_internal(d uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare events jsonb;
begin
 select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into events from (
  select id,event_kind,event_id from public.rj_station_displays
  where department_id=d and not revoked order by id for update
 ) x;
 return events;
end $$;
create or replace function public.rj_station_event_restore_internal(d uuid,c uuid,events jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.rj_station_displays s set call_id=null,event_kind=x.event_kind,event_id=x.event_id
 from jsonb_populate_recordset(null::public.rj_station_displays,events) x
 where s.id=x.id and s.department_id=d and not s.revoked and s.call_id=c
 and x.event_kind is not null and x.event_id is not null;
end $$;

-- Keep the actual installed listener implementation, including its dedicated-account checks.
-- Do not install the archived RC482 listener definition.
do $$ begin
 if to_regprocedure('public.rj_listener_import_rc488(uuid,jsonb)') is null then
  alter function public.rj_listener_import(uuid,jsonb) rename to rj_listener_import_rc488;
 end if;
end $$;
revoke all on function public.rj_listener_import_rc488(uuid,jsonb) from public,anon,authenticated;
create or replace function public.rj_listener_import(d uuid,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; events jsonb; cid uuid;
begin
 -- Same dedicated listener authorization; reject before touching display rows.
 if auth.uid() is null or public.rj_is_listener(d) is distinct from true or public.rj_module(d,'calls') is distinct from true then raise exception 'Not authorized';end if;
 perform pg_advisory_xact_lock(hashtext('rj-station-qr:'||d::text));
 events:=public.rj_station_event_snapshot_internal(d);
 r:=public.rj_listener_import_rc488(d,p);
 if r->>'status'='created' and r->>'qr'='published' then
  cid:=(r->>'call_id')::uuid;
  begin
   perform public.rj_station_queue_internal(d,cid);
   perform public.rj_station_event_restore_internal(d,cid,events);
  exception when others then
   -- Preserve the successful import. Existing heartbeat reports QR failures.
   r:=r||jsonb_build_object('qr','failed');
  end;
 end if;
 return r;
end $$;

-- Manual publish / reopen / extend. The existing RPC remains the authorization gate.
create or replace function public.rj_station_publish_multi(d uuid,c uuid)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare events jsonb; until_at timestamptz;
begin
 if auth.uid() is null or public.rj_call_manage(d) is distinct from true then raise exception 'Not authorized';end if;
 perform pg_advisory_xact_lock(hashtext('rj-station-qr:'||d::text));
 if c is null then
  perform public.rj_station_publish(d,null::uuid);
  delete from public.rj_station_incident_qrs where department_id=d;
  return null;
 end if;
 events:=public.rj_station_event_snapshot_internal(d);
 perform public.rj_station_publish(d,c);
 until_at:=public.rj_station_queue_internal(d,c);
 perform public.rj_station_event_restore_internal(d,c,events);
 return until_at;
end $$;
create or replace function public.rj_station_dismiss_incident(d uuid,c uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.rj_call_manage(d) is distinct from true then raise exception 'Not authorized';end if;
 perform pg_advisory_xact_lock(hashtext('rj-station-qr:'||d::text));
 delete from public.rj_station_incident_qrs where department_id=d and call_id=c;
 update public.rj_station_displays set call_id=null where department_id=d and call_id=c and not revoked;
end $$;

-- Station browser: preserve existing private-link validation and board data.
-- Never expose dispatch narrative or member data in this additional feed.
create or replace function public.rj_station_board_multi(s uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare base jsonb; d uuid; items jsonb:='[]'::jsonb;
begin
 base:=to_jsonb(public.rj_station_board(s));
 if base is null or jsonb_typeof(base) is distinct from 'object' then return null;end if;
 select department_id into d from public.rj_station_displays where secret::text=s::text and not revoked;
 if not found then return null;end if;
 if public.rj_module(d,'calls') is true then
  select coalesce(jsonb_agg(jsonb_build_object(
   'id',c.id,'title',c.kind,'incident_number',c.incident_number,
   'category',case when c.dispatch_category='both' then 'both' else coalesce(c.call_category,c.dispatch_category,'unclassified') end,
   'started_at',c.started_at,'expires_at',least(q.expires_at,k.expires_at),
   'param','call_checkin','token',k.token
  ) order by q.published_at desc,c.id),'[]'::jsonb) into items
  from public.rj_station_incident_qrs q
  join public.rj_calls c on c.id=q.call_id and c.department_id=q.department_id
  join public.rj_call_codes k on k.call_id=c.id
  where q.department_id=d and not c.cancelled and q.expires_at>now() and k.expires_at>now();
 end if;
 -- Legacy event QR remains available. Incident QRs use only the new queue.
 return base||jsonb_build_object('incident_qrs',items,'qr',case when base->'qr'->>'param'='call_checkin' then null else base->'qr' end);
end $$;

revoke all on function public.rj_station_queue_internal(uuid,uuid),public.rj_station_event_snapshot_internal(uuid),public.rj_station_event_restore_internal(uuid,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.rj_listener_import(uuid,jsonb),public.rj_station_qr_duration(uuid,integer),public.rj_station_publish_multi(uuid,uuid),public.rj_station_dismiss_incident(uuid,uuid),public.rj_station_board_multi(uuid) from public,anon,authenticated;
grant execute on function public.rj_listener_import(uuid,jsonb),public.rj_station_qr_duration(uuid,integer),public.rj_station_publish_multi(uuid,uuid),public.rj_station_dismiss_incident(uuid,uuid) to authenticated;
grant execute on function public.rj_station_board_multi(uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;
select 'RC489 station QR queue installed; default 60 minutes' as result;
