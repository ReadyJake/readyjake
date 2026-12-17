-- RC514: read-only, permission-filtered department readiness and accountability.
-- Uses existing annual training targets and verified departmental records.
begin;
set local lock_timeout='10s';
create or replace function public.rj514_readiness(d uuid)
returns jsonb language plpgsql stable security definer
set search_path='' set timezone='UTC' as $$
declare
 actor uuid:=auth.uid();
 admin boolean; tr boolean; hosted boolean; qual boolean; eq boolean;
 calls boolean; sessions boolean; calendar boolean;
 today date:=current_date;
 year_start timestamptz:=date_trunc('year',now());
 recent_start timestamptz:=now()-interval '90 days';
 previous_start timestamptz:=now()-interval '180 days';
 range_start timestamptz:=least(year_start,previous_start);
 result jsonb;
begin
 if actor is null
 or not exists(select 1 from public.memberships m where m.department_id=d and m.user_id=actor and m.status='active')
 or not exists(select 1 from public.departments z where z.id=d and z.verified and z.archived_at is null)
 then raise exception 'Active department membership required'; end if;
 admin:=coalesce(public.is_admin(d),false);
 tr:=(admin or coalesce(public.rj_can(d,'training'),false)) and coalesce(public.rj_module(d,'training_records'),false);
 hosted:=tr and coalesce(public.rj_module(d,'training_calendar'),false);
 qual:=(admin or coalesce(public.rj_can(d,'qualifications'),false)) and coalesce(public.rj_module(d,'personnel'),false);
 eq:=(admin or coalesce(public.rj_can(d,'equipment'),false)) and coalesce(public.rj_module(d,'inventory'),false);
 calls:=(admin or coalesce(public.rj_can(d,'attendance'),false)) and coalesce(public.rj_module(d,'calls'),false);
 sessions:=(admin or coalesce(public.rj_can(d,'attendance'),false)) and coalesce(public.rj_module(d,'attendance'),false);
 calendar:=(admin or coalesce(public.rj_can(d,'attendance'),false)) and coalesce(public.rj_module(d,'training_calendar'),false);
 if not (tr or qual or eq or calls or sessions or calendar) then raise exception 'No authorized readiness modules'; end if;

 with roster as (
  select m.user_id,p.display_name,p.department_managed
  from public.memberships m join public.profiles p on p.id=m.user_id
  where m.department_id=d and m.status='active'
 ),
 requirements as (
  select r.id,r.label,r.match_title,r.target_minutes
  from public.rj_training_requirements r where tr and r.department_id=d and r.active
 ),
 credit as (
  select r.user_id,t.title,r.minutes
  from public.rj_training_records r join public.rj_training_events t on t.id=r.event_id
  join roster m on m.user_id=r.user_id
  where hosted and t.department_id=d and not t.cancelled and t.starts_at>=year_start and t.starts_at<=now()
  union all
  select r.user_id,r.title,r.minutes from public.rj_manual_training r
  join roster m on m.user_id=r.user_id
  where tr and r.department_id=d and r.status='verified' and r.completed_on between year_start::date and today
 ),
 credited as (select user_id,coalesce(sum(minutes),0) minutes from credit group by user_id),
 requirement_progress as (
  select m.user_id,q.id,q.label,q.target_minutes,coalesce(sum(c.minutes),0) as credited_minutes
  from roster m cross join requirements q
  left join credit c on c.user_id=m.user_id and
   (coalesce(trim(q.match_title),'')='' or lower(trim(c.title))=lower(trim(q.match_title)))
  group by m.user_id,q.id,q.label,q.target_minutes
 ),
 training_targets as (
  select user_id,count(*) total,count(*) filter(where credited_minutes>=target_minutes) complete,
   jsonb_agg(jsonb_build_object('label',label,'target',target_minutes,'credited',credited_minutes)
   order by label,id) items
  from requirement_progress group by user_id
 ),
 pending_training as (
  select r.user_id,count(*) n from public.rj_manual_training r
  where tr and r.department_id=d and r.status='pending' group by r.user_id
 ),
 pending_qr as (
  select r.user_id,count(*) n from public.rj_training_checkins r
  join public.rj_training_events t on t.id=r.event_id
  where hosted and t.department_id=d and not t.cancelled and t.starts_at<=now()
  and not exists(select 1 from public.rj_training_records v where v.event_id=t.id and v.user_id=r.user_id)
  group by r.user_id
 ),
 credentials as (
  select q.user_id,
   count(*) filter(where q.status='verified') verified,
   count(*) filter(where q.status='verified' and q.expires_on<today) expired,
   count(*) filter(where q.status='verified' and q.expires_on between today and today+90) expiring,
   count(*) filter(where q.status='pending') pending,
   count(*) filter(where q.status='verified' and q.expires_on is null) no_date,
   coalesce(jsonb_agg(jsonb_build_object('title',q.title,'expires',q.expires_on,'status',q.status) order by q.expires_on nulls last,q.title)
     filter(where q.status='pending' or (q.status='verified' and q.expires_on<=today+90)),'[]'::jsonb) items
  from public.rj_qualifications q where qual and q.department_id=d group by q.user_id
 ),
 equipment as (
  select a.user_id,count(*) issued,
   count(*) filter(where a.replacement_on<today) overdue,
   count(*) filter(where a.replacement_on between today and today+90) due,
   count(*) filter(where a.inspection_due<=today) inspections,
   count(*) filter(where a.condition in ('Needs repair','Out of service')) condition_alerts,
   count(*) filter(where a.condition is null or a.condition='Unknown') unknown_condition,
   count(*) filter(where a.replacement_on is null) no_date,
   coalesce(jsonb_agg(jsonb_build_object('item',a.item,'replacement',a.replacement_on,
   'inspection',a.inspection_due,'condition',a.condition) order by a.item)
   filter(where a.replacement_on<=today+90 or a.inspection_due<=today or a.condition in ('Needs repair','Out of service')),'[]'::jsonb) items
  from public.rj_issued_equipment a
  where eq and a.department_id=d and a.user_id is not null and a.returned_on is null
   and a.condition is distinct from 'Retired' group by a.user_id
 ),
 -- Only department-wide calendar events, never restricted event titles/audiences.
 events as (
  select c.id,'call'::text source,'Incidents'::text kind,c.started_at ts from public.rj_calls c
   where calls and c.department_id=d and not c.cancelled and c.started_at between range_start and now()
  union all
  select t.id,'training','Hosted training',t.starts_at from public.rj_training_events t
   where hosted and t.department_id=d and not t.cancelled and t.starts_at between range_start and now()
  union all
  select s.id,'session',case when lower(s.kind::text)='meeting' then 'Meetings' else 'Work sessions' end,s.starts_at
   from public.rj_sessions s where sessions and s.department_id=d and not s.cancelled and s.starts_at between range_start and now()
   and lower(s.kind::text) in ('meeting','work')
  union all
  select e.id,'calendar',case when lower(e.category::text)='department meeting' then 'Meetings'
   when lower(e.category::text)='work session' then 'Work sessions' else 'Other events' end,e.starts_at
   from public.rj_calendar_events e where calendar and e.department_id=d and e.audience='all'
   and not e.cancelled and e.attendance_enabled and e.starts_at between range_start and now()
 ),
 attendance as (
  select e.kind,e.ts,a.user_id from events e join public.rj_call_attendance a on e.source='call' and a.call_id=e.id and a.department_id=d
  union all select e.kind,e.ts,a.user_id from events e join public.rj_training_records a on e.source='training' and a.event_id=e.id
  union all select e.kind,e.ts,a.user_id from events e join public.rj_session_attendance a on e.source='session' and a.session_id=e.id
  union all select e.kind,e.ts,a.user_id from events e join public.rj_calendar_attendance a on e.source='calendar' and a.event_id=e.id
 ),
 event_kinds as (
   select 'Incidents'::text kind where calls union all
   select 'Hosted training' where hosted union all
   select 'Meetings' where sessions or calendar union all
   select 'Work sessions' where sessions or calendar union all
   select 'Other events' where calendar
 ),
 totals as (
  select k.kind,count(e.id) filter(where e.ts>=year_start) ytd,
   count(e.id) filter(where e.ts>=recent_start) recent,
   count(e.id) filter(where e.ts>=previous_start and e.ts<recent_start) previous
  from event_kinds k left join events e on e.kind=k.kind group by k.kind
 ),
 member_totals as (
  select a.user_id,a.kind,count(*) filter(where a.ts>=year_start) ytd,
   count(*) filter(where a.ts>=recent_start) recent,
   count(*) filter(where a.ts>=previous_start and a.ts<recent_start) previous
  from attendance a group by a.user_id,a.kind
 ),
 participation as (
  select m.user_id,jsonb_agg(jsonb_build_object('kind',t.kind,
    'ytd',coalesce(a.ytd,0),'ytd_total',t.ytd,
    'recent',coalesce(a.recent,0),'recent_total',t.recent,
    'previous',coalesce(a.previous,0),'previous_total',t.previous) order by t.kind) items
  from roster m cross join totals t left join member_totals a on a.user_id=m.user_id and a.kind=t.kind
  group by m.user_id
 ),
 member_rows as (
 select m.user_id,m.display_name,m.department_managed,
  case when tr then jsonb_build_object('minutes',coalesce(c.minutes,0),
   'requirements',coalesce(t.total,0),'complete',coalesce(t.complete,0),
   'pending',coalesce(p.n,0)+coalesce(qr.n,0),'items',coalesce(t.items,'[]'::jsonb)) end training,
  case when qual then jsonb_build_object('verified',coalesce(q.verified,0),'expired',coalesce(q.expired,0),
   'expiring',coalesce(q.expiring,0),'pending',coalesce(q.pending,0),'no_date',coalesce(q.no_date,0),
   'items',coalesce(q.items,'[]'::jsonb)) end qualifications,
  case when eq then jsonb_build_object('issued',coalesce(e.issued,0),'overdue',coalesce(e.overdue,0),'due',coalesce(e.due,0),
   'inspections',coalesce(e.inspections,0),'condition_alerts',coalesce(e.condition_alerts,0),
   'unknown_condition',coalesce(e.unknown_condition,0),'no_date',coalesce(e.no_date,0),
   'items',coalesce(e.items,'[]'::jsonb)) end equipment,
  a.items participation
 from roster m left join credited c on c.user_id=m.user_id
 left join training_targets t on t.user_id=m.user_id left join pending_training p on p.user_id=m.user_id
 left join pending_qr qr on qr.user_id=m.user_id left join credentials q on q.user_id=m.user_id
 left join equipment e on e.user_id=m.user_id left join participation a on a.user_id=m.user_id
 )
 select jsonb_build_object('as_of',now(),'year',extract(year from today)::integer,
  'training',tr,'qualifications',qual,'equipment',eq,'personnel',coalesce(public.rj_module(d,'personnel'),false),'participation',calls or sessions or calendar or hosted,
  'inventory_unassigned',case when eq then (select count(*) from public.rj_issued_equipment a
    where a.department_id=d and a.condition is distinct from 'Retired' and (a.user_id is null or a.returned_on is not null)) end,
  'members',coalesce(jsonb_agg(to_jsonb(x) order by x.display_name,x.user_id),'[]'::jsonb))
 into result from member_rows x;
 return result;
end $$;
revoke all on function public.rj514_readiness(uuid) from public,anon,authenticated;
grant execute on function public.rj514_readiness(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
