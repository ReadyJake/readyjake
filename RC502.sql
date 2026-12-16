begin;
-- Read-only department member statistics. No clinical data or contact data returned.
create or replace function public.rj_member_quicklook(d uuid,u uuid,from_day date,to_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 a timestamptz; b timestamptz; result jsonb:='{}'; v jsonb;
begin
 if auth.uid() is null or public.is_member(d) is distinct from true
 or not exists(select 1 from public.memberships m where m.department_id=d and m.user_id=u and m.status='active')
 or not exists(select 1 from public.departments x where x.id=d and x.verified and x.archived_at is null)
 or (u<>auth.uid() and not (coalesce(public.is_admin(d),false) or coalesce(public.rj_can(d,'attendance'),false) or coalesce(public.rj_can(d,'training'),false) or coalesce(public.rj_can(d,'qualifications'),false) or coalesce(public.rj_can(d,'equipment'),false))) then
 raise exception 'Member quick look not authorized'; end if;
 if from_day is null or to_day is null or from_day>to_day or to_day>date '2200-12-31' or from_day<date '1900-01-01' then raise exception 'Invalid date range'; end if;
 a:=from_day::timestamp at time zone 'UTC'; b:=(to_day+1)::timestamp at time zone 'UTC';
 if public.rj_module(d,'calls') and (u=auth.uid() or public.rj_can(d,'attendance') or public.is_admin(d)) then
 with calls as (select c.id,lower(coalesce(nullif(c.call_category::text,''),nullif(c.dispatch_category::text,''),case when c.incident_number ~* '^WORF([[:space:]]|$)' then 'fire' when c.incident_number ~* '^WORM([[:space:]]|$)' then 'ems' else 'unclassified' end)) category,
 exists(select 1 from public.rj_call_attendance r where r.call_id=c.id and r.department_id=d and r.user_id=u) attended
 from public.rj_calls c where c.department_id=d and not c.cancelled and c.started_at>=a and c.started_at<b and c.started_at<=now())
 select jsonb_build_object('total',count(*),'attended',count(*) filter(where attended),
 'fire_total',count(*) filter(where category in ('fire','both')),'fire_attended',count(*) filter(where attended and category in ('fire','both')),
 'ems_total',count(*) filter(where category in ('ems','both')),'ems_attended',count(*) filter(where attended and category in ('ems','both'))) into v from calls;
 result:=result||jsonb_build_object('calls',v);
 end if;
 if public.rj_module(d,'attendance') and (u=auth.uid() or public.rj_can(d,'attendance') or public.is_admin(d)) then
 with sessions as (select s.id,lower(s.kind::text) kind,exists(select 1 from public.rj_session_attendance r where r.session_id=s.id and r.user_id=u) attended from public.rj_sessions s where s.department_id=d and not s.cancelled and s.starts_at>=a and s.starts_at<b and s.starts_at<=now())
 select jsonb_build_object('meeting_total',count(*) filter(where kind='meeting'),'meeting_attended',count(*) filter(where kind='meeting' and attended),'work_total',count(*) filter(where kind='work'),'work_attended',count(*) filter(where kind='work' and attended)) into v from sessions;
 result:=result||jsonb_build_object('sessions',v);
 end if;
 if (public.rj_module(d,'training_calendar') or public.rj_module(d,'training_records')) and (u=auth.uid() or public.rj_can(d,'training') or public.is_admin(d)) then
 with events as (select t.id,exists(select 1 from public.rj_training_records r where r.event_id=t.id and r.user_id=u) attended from public.rj_training_events t where t.department_id=d and not t.cancelled and t.starts_at>=a and t.starts_at<b and t.starts_at<=now() and public.rj_module(d,'training_calendar')),
 records as (select t.title,t.starts_at::text completed,r.minutes,'Hosted training'::text source from public.rj_training_records r join public.rj_training_events t on t.id=r.event_id where r.user_id=u and t.department_id=d and not t.cancelled and t.starts_at>=a and t.starts_at<b and t.starts_at<=now() and public.rj_module(d,'training_calendar')
 union all select m.title,m.completed_on::text,m.minutes,'Department-verified manual training' from public.rj_manual_training m where m.department_id=d and m.user_id=u and m.status='verified' and m.completed_on between from_day and least(to_day,(now() at time zone 'UTC')::date) and public.rj_module(d,'training_records'))
 select jsonb_build_object('total',(select count(*) from events),'attended',(select count(*) from events where attended),'minutes',coalesce(sum(minutes),0),'history',coalesce(jsonb_agg(jsonb_build_object('title',title,'completed',completed,'minutes',minutes,'source',source) order by completed desc),'[]'::jsonb)) into v from records;
 result:=result||jsonb_build_object('training',v);
 end if;
 if public.rj_module(d,'personnel') and (u=auth.uid() or public.rj_can(d,'qualifications') or public.is_admin(d)) then
 select jsonb_build_object('verified',count(*) filter(where status='verified'),'expired',count(*) filter(where status='verified' and expires_on<current_date),'due',count(*) filter(where status='verified' and expires_on between current_date and current_date+90)) into v from public.rj_qualifications where department_id=d and user_id=u;
 result:=result||jsonb_build_object('qualifications',v);
 end if;
 if public.rj_module(d,'inventory') and (u=auth.uid() or public.rj_can(d,'equipment') or public.is_admin(d)) then
 select jsonb_build_object('issued',count(*),'replacement_due',count(*) filter(where replacement_on<=current_date+90),'inspection_due',count(*) filter(where inspection_due<=current_date)) into v from public.rj_issued_equipment where department_id=d and user_id=u and returned_on is null;
 result:=result||jsonb_build_object('equipment',v);
 end if;
 return result;
end $$;
revoke all on function public.rj_member_quicklook(uuid,uuid,date,date) from public,anon,authenticated;
grant execute on function public.rj_member_quicklook(uuid,uuid,date,date) to authenticated;
notify pgrst,'reload schema';
commit;
