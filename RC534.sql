-- RC534: all member training/activity types use one permission-checked correction action.
-- Requires RC532. Includes idempotent RC533 setup. No records changed on install.
begin;
set local lock_timeout='10s';


set local lock_timeout='10s';

create or replace function public.rj533_void_training(d uuid,u uuid,k text,s uuid,expected_status text,expected_minutes integer,reason text)
returns void language plpgsql security definer set search_path='' as $$
declare a public.rj_manual_training%rowtype; e public.rj_training_events%rowtype;
 r public.rj_training_records%rowtype; prior_allocation jsonb; removed jsonb; n integer;
begin
 if public.rj530_officer(d) is distinct from true or u is null or s is null or
 k is null or k not in ('manual','training') then
  raise exception 'Training officer required' using errcode='42501';
 end if;
 if u=auth.uid() and public.rj532_self_training(d) is distinct from true then
  raise exception 'Another training officer must remove your own record' using errcode='42501';
 end if;
 if reason is null or length(btrim(reason)) not between 1 and 500 then raise exception 'Enter a correction reason (1–500 characters)';end if;
 -- Same lock order as RC530 evolution editing, so credit and allocation change together.
 perform pg_advisory_xact_lock(hashtextextended('rj530:'||d::text,0));
 if k='manual' then
  select * into a from public.rj_manual_training where id=s and department_id=d and user_id=u for update;
  if not found or a.status not in ('pending','verified','denied')
   or (a.status='denied' and (coalesce(a.review_note,'') like 'Voided (RC533):%' or coalesce(a.review_note,'') like 'Reclassified as %')) then
   raise exception 'Training record unavailable or already removed';
  end if;
  if a.status::text is distinct from expected_status or a.minutes is distinct from expected_minutes then
   raise exception 'Training record changed. Refresh history and try again.';
  end if;
  removed:=to_jsonb(a);
  -- Retain the original training ID and evidence links. Denied is non-creditable
  -- in all existing verified-training calculations and allows corrected re-entry.
  update public.rj_manual_training set status='denied',reviewed_by=auth.uid(),reviewed_at=clock_timestamp(),
    review_note=left('Voided (RC533): '||btrim(reason),1000) where id=s;
 else
  select * into e from public.rj_training_events where id=s and department_id=d for update;
  if not found or e.cancelled then raise exception 'Training event unavailable';end if;
  select * into r from public.rj_training_records where event_id=s and user_id=u for update;
  if not found then raise exception 'Training attendance already removed or unavailable';end if;
  if expected_status is distinct from 'verified' or r.minutes is distinct from expected_minutes then
   raise exception 'Training attendance changed. Refresh history and try again.';
  end if;
  removed:=to_jsonb(r);
  -- The hosted ledger represents verified credit only, so remove this member's
  -- credit row, not the shared event or the independent QR-arrival record.
  delete from public.rj_training_records where event_id=s and user_id=u;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Training removal not confirmed';end if;
 end if;
 -- Snapshot and remove any associated training evolution allocation to prevent
 -- obsolete breakdowns being restored if the member's credit is later re-entered.
 delete from public.rj_training_evolution_allocations t
 where t.department_id=d and t.source_id=s and t.user_id=u and t.kind=case when k='manual' then 'manual' else 'event' end
 returning to_jsonb(t) into prior_allocation;
 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'incorrect training removed',jsonb_build_object(
  'source_kind',k,'source_id',s,'member_id',u,'reason',btrim(reason),
  'previous_record',removed,'previous_evolutions',prior_allocation,'self_review',u=auth.uid()));
end $$;
revoke all on function public.rj533_void_training(uuid,uuid,text,uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.rj533_void_training(uuid,uuid,text,uuid,text,integer,text) to authenticated;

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
revoke all on function public.rj531_history(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.rj531_history(uuid,uuid,integer) to authenticated;


-- Each ledger retains its own officer/module permission. The account-specific
-- exception from RC532 is extended to the attendance/event ledgers, not to other users.
create or replace function public.rj534_can_remove(d uuid,u uuid,k text)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(
 case
  when k in ('manual','training') then public.rj530_officer(d) and
     (u<>auth.uid() or public.rj532_self_training(d))
  when k in ('session','calendar') then public.rj531_access(d,u,case when k='session' then 'attendance' else 'events' end,true)
     and (u<>auth.uid() or auth.uid()='19343d32-832d-4fba-b734-3e61e9e3cb7f'::uuid)
  else false end,false)
 and auth.uid() is not null and u is not null
$$;

-- Reuse the original history access and safely add per-row delete eligibility.
-- This avoids client-side guesses based on the displayed event category or status.
create or replace function public.rj534_history(d uuid,u uuid,y integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare rows jsonb;
begin
 rows:=public.rj531_history(d,u,y);
 return coalesce((select jsonb_agg(x.item||jsonb_build_object('can_delete',public.rj534_can_remove(d,u,x.item->>'kind')) order by x.ordinal)
  from jsonb_array_elements(rows) with ordinality as x(item,ordinal)),'[]'::jsonb);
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
   or session_row.minutes is distinct from expected_minutes then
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
  if not found or expected_status is distinct from 'recorded' or cal.minutes is distinct from expected_minutes then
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

revoke all on function public.rj534_can_remove(uuid,uuid,text),public.rj534_history(uuid,uuid,integer),public.rj534_remove_entry(uuid,uuid,text,uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.rj534_history(uuid,uuid,integer),public.rj534_remove_entry(uuid,uuid,text,uuid,text,integer,text) to authenticated;
notify pgrst,'reload schema';
commit;
select 'RC534 installed' as status;
