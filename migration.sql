begin;
alter table public.rj_station_displays add column event_kind text check(event_kind in ('training','session','calendar')), add column event_id uuid, add column board_notice text not null default '';
-- Existing call publishing remains compatible and replaces other QR types.
create or replace function public.rj_station_publish(d uuid,c uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.rj_call_manage(d) then raise exception 'Not authorized'; end if;
 if c is not null then
  if not exists(select 1 from public.rj_calls where id=c and department_id=d and not cancelled) then raise exception 'Invalid incident'; end if;
  perform public.rj_call_open(c);
 end if;
 update public.rj_station_displays set call_id=c,event_kind=null,event_id=null where department_id=d and not revoked;
end $$;
create function public.rj_station_event(d uuid,k text,e uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.rj_module(d,'calls') then raise exception 'Station displays unavailable'; end if;
 if k='training' then
  if not public.rj_can(d,'training') or not exists(select 1 from public.rj_training_events where id=e and department_id=d and not cancelled) then raise exception 'Not authorized'; end if;
  perform public.rj_open_training_checkin(e);
 elsif k='session' then
  if not public.rj_can(d,'attendance') or not exists(select 1 from public.rj_sessions where id=e and department_id=d and not cancelled) then raise exception 'Not authorized'; end if;
  perform public.rj_open_checkin(e);
 elsif k='calendar' then
  if not public.rj_can(d,'events') or not exists(select 1 from public.rj_calendar_events where id=e and department_id=d and audience='all' and not cancelled and qr_enabled) then raise exception 'Only department-wide events can be displayed'; end if;
  perform public.rj_calendar_open(e);
 else raise exception 'Invalid event type'; end if;
 update public.rj_station_displays set call_id=null,event_kind=k,event_id=e where department_id=d and not revoked;
end $$;
create function public.rj_station_notice(d uuid,n text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin(d) or not public.rj_module(d,'calls') or length(coalesce(n,''))>1000 then raise exception 'Not authorized or invalid notice'; end if;
 update public.rj_station_displays set board_notice=coalesce(n,'') where department_id=d and not revoked;
end $$;
create function public.rj_station_board(s uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v public.rj_station_displays%rowtype; dept text; qr jsonb; events jsonb; apparatus jsonb; deficiencies bigint;
begin
 select * into v from public.rj_station_displays where secret=s and not revoked;
 if not found or not public.rj_module(v.department_id,'calls') then return null; end if;
 select name into dept from public.departments where id=v.department_id and verified and archived_at is null;
 if dept is null then return null; end if;
 if v.call_id is not null then
  select jsonb_build_object('title',c.incident_number||' · '||c.kind,'param','call_checkin','token',q.token,'expires_at',q.expires_at) into qr from public.rj_calls c join public.rj_call_codes q on q.call_id=c.id where c.id=v.call_id and c.department_id=v.department_id and not c.cancelled and q.expires_at>now();
 elsif v.event_kind='training' and public.rj_module(v.department_id,'training_calendar') then
  select jsonb_build_object('title',c.title,'param','training_checkin','token',q.token,'expires_at',q.expires_at) into qr from public.rj_training_events c join public.rj_training_codes q on q.event_id=c.id where c.id=v.event_id and c.department_id=v.department_id and not c.cancelled and q.expires_at>now();
 elsif v.event_kind='session' and public.rj_module(v.department_id,'attendance') then
  select jsonb_build_object('title',c.title,'param','checkin','token',q.token,'expires_at',q.expires_at) into qr from public.rj_sessions c join public.rj_session_codes q on q.session_id=c.id where c.id=v.event_id and c.department_id=v.department_id and not c.cancelled and q.expires_at>now();
 elsif v.event_kind='calendar' and public.rj_module(v.department_id,'training_calendar') then
  select jsonb_build_object('title',c.title,'param','calendar_checkin','token',q.token,'expires_at',q.expires_at) into qr from public.rj_calendar_events c join public.rj_calendar_codes q on q.event_id=c.id where c.id=v.event_id and c.department_id=v.department_id and c.audience='all' and c.qr_enabled and not c.cancelled and q.expires_at>now();
 end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.starts_at),'[]'::jsonb) into events from (
  select * from (
   select t.title,t.starts_at,'Training'::text as kind from public.rj_training_events t where not t.cancelled and t.department_id=v.department_id and public.rj_module(v.department_id,'training_calendar')
   union all select c.title,c.starts_at,c.category from public.rj_calendar_events c where c.department_id=v.department_id and c.audience='all' and not c.cancelled and public.rj_module(v.department_id,'training_calendar')
   union all select c.title,c.starts_at,c.kind from public.rj_sessions c where c.department_id=v.department_id and not c.cancelled and public.rj_module(v.department_id,'attendance')
   union all select t.title,t.starts_at,'District training' from public.rj_training_events t join public.departments h on h.id=t.department_id join public.departments r on r.id=v.department_id where t.department_id<>v.department_id and not t.cancelled and h.verified and h.archived_at is null and public.rj_module(h.id,'training_calendar') and public.rj_module(h.id,'district_calendar') and public.rj_module(r.id,'district_calendar') and (r.id=any(t.invited_departments) or (t.shared_district and h.district_key is not null and h.district_key=r.district_key))
  ) u where starts_at>=now() order by starts_at limit 8
 ) x;
 if public.rj_module(v.department_id,'apparatus') then
  select coalesce(jsonb_agg(jsonb_build_object('name',a.name,'unit',a.unit_number,'status',a.status) order by a.unit_number),'[]'::jsonb) into apparatus from public.rj_apparatus a where a.department_id=v.department_id and a.status<>'Retired';
 end if;
 if public.rj_module(v.department_id,'maintenance') then
  select count(*) into deficiencies from public.rj_maintenance_orders where department_id=v.department_id and apparatus_id is not null and status not in ('Resolved','Cancelled');
 end if;
 return jsonb_build_object('label',v.label,'department',dept,'qr',qr,'events',events,'apparatus',apparatus,'deficiencies',deficiencies,'notice',v.board_notice);
end $$;
revoke all on function public.rj_station_event(uuid,text,uuid),public.rj_station_notice(uuid,text),public.rj_station_board(uuid) from public,anon,authenticated;
grant execute on function public.rj_station_event(uuid,text,uuid),public.rj_station_notice(uuid,text) to authenticated;
grant execute on function public.rj_station_board(uuid) to anon,authenticated;
commit;
