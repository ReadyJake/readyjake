begin;
-- Gary: department-specific timeline, with independent fire/EMS records.
create table if not exists public.rj_response_metrics (
 call_id uuid not null references public.rj_calls(id) on delete cascade,
 service text not null check(service in ('fire','ems')),
 response_status text not null default 'undetermined' check(response_status in ('responded','no_response','cancelled','undetermined')),
 dispatched_at timestamptz not null,
 signon_at timestamptz,
 apparatus_at timestamptz,
 scene_at timestamptz,
 clear_at timestamptz,
 available_at timestamptz,
 source text not null default 'dispatch' check(source in ('dispatch','officer')),
 updated_at timestamptz not null default now(),
 primary key(call_id,service),
 check(signon_at is null or signon_at>=dispatched_at),
 check(apparatus_at is null or apparatus_at>=dispatched_at),
 check(scene_at is null or scene_at>=dispatched_at),
 check(clear_at is null or (scene_at is not null and clear_at>=scene_at)),
 check(available_at is null or available_at>=dispatched_at),
 check(response_status not in ('no_response','cancelled') or scene_at is null)
);
alter table public.rj_response_metrics enable row level security;
revoke all on public.rj_response_metrics from public,anon,authenticated;

-- Conservative exact agency-leading event recognition. Unknown formats remain unknown.
create or replace function public.rj_derive_response(c uuid)
returns void language plpgsql security definer set search_path='' as $$
declare x record; a text; svc text; rowtext text; m text[]; localday date; clock time; prev time; ts timestamptz; s timestamptz; signon timestamptz; apparatus timestamptz; scene timestamptz; cleared timestamptz; available timestamptz; noresp boolean; cancelled_event boolean; status text; ids text[];
begin
 select i.*, k.started_at into x from public.rj_dispatch_imports i join public.rj_calls k on k.id=i.call_id where i.call_id=c;
 if not found then return; end if;
 ids:=array_append(coalesce(x.aliases,array[]::text[]),x.incident_number);
 foreach a in array array['WORF','WORM'] loop
  if not exists(select 1 from unnest(ids) z where split_part(z,' ',1)=a) then continue; end if;
  svc:=case when a='WORF' then 'fire' else 'ems' end;
  -- Agency incident number encodes its local dispatch date/time.
  select min(split_part(z,' ',2)) into rowtext from unnest(ids) z where split_part(z,' ',1)=a;
  localday:=split_part(rowtext,'//',1)::date; prev:=split_part(rowtext,'//',2)::time;
  s:=(localday+prev) at time zone 'America/New_York';
  if (s at time zone 'America/New_York')<>localday+prev or ((s-interval '1 hour') at time zone 'America/New_York')=localday+prev or ((s+interval '1 hour') at time zone 'America/New_York')=localday+prev then continue; end if;
  signon:=null; apparatus:=null; scene:=null; cleared:=null; available:=null; noresp:=false; cancelled_event:=false;
  for rowtext in select regexp_split_to_table(x.narrative,E'\\n') loop
   m:=regexp_match(rowtext,'^\s*([0-9]{2}:[0-9]{2})\s+(.+)$');
   if m is null then continue; end if;
   begin clock:=m[1]::time; exception when others then continue; end;
   -- Only a large backward clock jump is treated as midnight; out-of-order entries otherwise require review.
   if clock<prev and prev-clock>interval '12 hours' then localday:=localday+1; end if;
   prev:=clock; ts:=(localday+clock) at time zone 'America/New_York';
   if ts<s or ts>s+interval '7 days' or (ts at time zone 'America/New_York')<>localday+clock or ((ts-interval '1 hour') at time zone 'America/New_York')=localday+clock or ((ts+interval '1 hour') at time zone 'America/New_York')=localday+clock then continue; end if;
   if m[2] ~* ('^'||a||'\s+(Sign(ed)?[ -]?On|Sign[ -]?On)\s*$') then signon:=least(signon,ts); end if;
   if a='WORF' and m[2] ~* ('^'||a||'\s+(Engine|Tanker|Tender|Ladder|Rescue|Truck|Brush|Squad|Utility)\s*[0-9A-Z-]*\s+(Responding|En Route)\s*$') then apparatus:=least(apparatus,ts); end if;
   if m[2] ~* ('^'||a||'\s+On Scene\s*$') then scene:=least(scene,ts); end if;
   if m[2] ~* ('^'||a||'\s+(Clear(ed)? Scene|Clear of Scene)\s*$') then cleared:=greatest(cleared,ts); end if;
   if m[2] ~* ('^'||a||'\s+In Service\s*/\s*In Qtrs\s*$') then available:=greatest(available,ts); end if;
   if m[2] ~* ('^'||a||'\s+(No Response|No Personnel Responded|Unable to Respond)\s*$') then noresp:=true; end if;
   if m[2] ~* ('^'||a||'\s+Cancel(l)?ed\s*$') then cancelled_event:=true; end if;
  end loop;
  status:=case when scene is not null and (noresp or cancelled_event) then 'undetermined' when scene is not null then 'responded' when noresp and not cancelled_event and apparatus is null then 'no_response' when cancelled_event and not noresp and apparatus is null then 'cancelled' else 'undetermined' end;
  if scene is null or cleared<scene then cleared:=null; end if;
  insert into public.rj_response_metrics(call_id,service,response_status,dispatched_at,signon_at,apparatus_at,scene_at,clear_at,available_at)
  values(c,svc,status,s,signon,apparatus,scene,cleared,available)
  on conflict(call_id,service) do update set response_status=excluded.response_status,dispatched_at=excluded.dispatched_at,signon_at=excluded.signon_at,apparatus_at=excluded.apparatus_at,scene_at=excluded.scene_at,clear_at=excluded.clear_at,available_at=excluded.available_at,updated_at=now() where public.rj_response_metrics.source='dispatch';
 end loop;
end $$;
revoke all on function public.rj_derive_response(uuid) from public,anon,authenticated;
create or replace function public.rj_response_trigger() returns trigger language plpgsql security definer set search_path='' as $$ begin begin perform public.rj_derive_response(new.call_id); exception when others then raise warning 'Response metric derivation failed for call % (SQLSTATE %)',new.call_id,sqlstate; end; return new; end $$;
revoke all on function public.rj_response_trigger() from public,anon,authenticated;
drop trigger if exists rj_response_capture on public.rj_dispatch_imports;
create trigger rj_response_capture after insert or update on public.rj_dispatch_imports for each row execute function public.rj_response_trigger();
-- Existing reports are processed without opening attendance QRs.
do $$ declare c uuid; begin for c in select call_id from public.rj_dispatch_imports loop begin perform public.rj_derive_response(c); exception when others then raise warning 'Response metric backfill failed for call % (SQLSTATE %)',c,sqlstate; end; end loop; end $$;

create or replace function public.rj_response_edit(c uuid, svc text, p jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare d uuid; old jsonb; fresh jsonb;
begin
 select department_id into d from public.rj_calls where id=c for update;
 if d is null or auth.uid() is null or public.rj_call_manage(d) is distinct from true then raise exception 'Not authorized'; end if;
 if svc not in ('fire','ems') or coalesce(length(trim(p->>'reason')),0) not between 1 and 500 then raise exception 'Service and correction reason required'; end if;
 select to_jsonb(r) into old from public.rj_response_metrics r where call_id=c and service=svc;
 insert into public.rj_response_metrics(call_id,service,response_status,dispatched_at,signon_at,apparatus_at,scene_at,clear_at,available_at,source)
 values(c,svc,p->>'response_status',(p->>'dispatched_at')::timestamptz,(p->>'signon_at')::timestamptz,(p->>'apparatus_at')::timestamptz,(p->>'scene_at')::timestamptz,(p->>'clear_at')::timestamptz,(p->>'available_at')::timestamptz,'officer')
 on conflict(call_id,service) do update set response_status=excluded.response_status,dispatched_at=excluded.dispatched_at,signon_at=excluded.signon_at,apparatus_at=excluded.apparatus_at,scene_at=excluded.scene_at,clear_at=excluded.clear_at,available_at=excluded.available_at,source='officer',updated_at=now();
 select to_jsonb(r) into fresh from public.rj_response_metrics r where call_id=c and service=svc;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'response metrics corrected',jsonb_build_object('call',c,'reason',p->>'reason','before',old,'after',fresh));
end $$;
create or replace function public.rj_response_report(d uuid, y integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or public.rj_call_manage(d) is distinct from true or y not between 1900 and 2200 then raise exception 'Not authorized or invalid year'; end if;
 return coalesce((select jsonb_agg(to_jsonb(t) order by t.started_at,t.service) from (
 select c.id as call_id,c.incident_number,c.kind,c.started_at,c.cancelled,c.call_category,c.dispatch_category,coalesce(r.service,sv.service) service,coalesce(r.response_status,'undetermined') response_status,r.dispatched_at,r.signon_at,r.apparatus_at,r.scene_at,r.clear_at,r.available_at,r.source,
 (select count(*) from public.rj_call_attendance a where a.call_id=c.id and a.assignment='Scene') scene_members,
 (select count(*) from public.rj_call_attendance a where a.call_id=c.id and a.assignment in ('Station','Standby')) station_members
 from public.rj_calls c left join lateral (select service from unnest(case coalesce(c.call_category,c.dispatch_category,case when c.incident_number like 'WORF %' then 'fire' when c.incident_number like 'WORM %' then 'ems' else 'unclassified' end) when 'both' then array['fire','ems'] when 'fire' then array['fire'] when 'ems' then array['ems'] else array[null::text] end) as s(service) union select service from public.rj_response_metrics m where m.call_id=c.id) sv on true left join public.rj_response_metrics r on r.call_id=c.id and r.service=sv.service where c.department_id=d and c.started_at>=make_timestamptz(y,1,1,0,0,0,'America/New_York') and c.started_at<make_timestamptz(y+1,1,1,0,0,0,'America/New_York')) t),'[]'::jsonb);
end $$;
revoke all on function public.rj_response_edit(uuid,text,jsonb),public.rj_response_report(uuid,integer) from public,anon,authenticated;
grant execute on function public.rj_response_edit(uuid,text,jsonb),public.rj_response_report(uuid,integer) to authenticated;
commit;
select 'Gary response metrics installed' as status;
