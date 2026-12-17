-- RC512 automated reminders, in-app message center.
begin;
set local lock_timeout='10s';
create extension if not exists pg_cron;

create table if not exists public.rj512_settings (
 department_id uuid primary key references public.departments(id) on delete cascade,
 enabled boolean not null default true,
 training_hours integer[] not null default array[24,1],
 meeting_hours integer[] not null default array[24,1],
 qualification_days integer[] not null default array[90,60,30,7,0],
 equipment_days integer[] not null default array[90,60,30,0],
 inspection_days integer[] not null default array[7,0],
 weekly_maintenance boolean not null default true,
 weekly_reviews boolean not null default true
);
create table if not exists public.rj512_queue (
 department_id uuid not null references public.departments(id) on delete cascade,
 notice_key text not null,
 created_at timestamptz not null default now(),
 primary key(department_id,notice_key)
);
create table if not exists public.rj512_reads (
 department_id uuid not null,
 notice_key text not null,
 user_id uuid not null references auth.users(id) on delete cascade,
 read_at timestamptz not null default now(),
 primary key(department_id,notice_key,user_id),
 foreign key(department_id,notice_key) references public.rj512_queue(department_id,notice_key) on delete cascade
);
alter table public.rj512_settings enable row level security;
alter table public.rj512_queue enable row level security;
alter table public.rj512_reads enable row level security;
revoke all on public.rj512_settings,public.rj512_queue,public.rj512_reads from public,anon,authenticated;

create or replace function public.rj512_int_array(v jsonb, max_value integer, min_value integer)
returns integer[] language plpgsql immutable set search_path='' as $$
declare a integer[]; x jsonb;
begin
 if jsonb_typeof(v) is distinct from 'array' or jsonb_array_length(v)>10 then
  raise exception 'Choose up to ten reminder intervals'; end if;
 for x in select value from jsonb_array_elements(v) loop
  if jsonb_typeof(x)<>'number' or (x::text !~ '^[0-9]{1,4}$') or (x::text)::integer not between min_value and max_value
  then raise exception 'Invalid reminder interval'; end if;
 end loop;
 select coalesce(array_agg(distinct (value::text)::integer order by (value::text)::integer desc),'{}'::integer[])
 into a from jsonb_array_elements(v);
 return a;
end $$;

create or replace function public.rj512_config(d uuid,p jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.rj512_settings%rowtype;
begin
 if auth.uid() is null or public.is_member(d) is distinct from true or public.is_admin(d) is distinct from true
 or not exists(select 1 from public.departments x where x.id=d and x.verified and x.archived_at is null)
 then raise exception 'Department administrator required'; end if;
 insert into public.rj512_settings(department_id) values(d) on conflict do nothing;
 if p is not null then
  if jsonb_typeof(p)<>'object' or jsonb_typeof(p->'enabled') is distinct from 'boolean'
  or jsonb_typeof(p->'weekly_maintenance') is distinct from 'boolean'
  or jsonb_typeof(p->'weekly_reviews') is distinct from 'boolean'
  then raise exception 'Invalid reminder settings'; end if;
  update public.rj512_settings set
   enabled=(p->>'enabled')::boolean,
   training_hours=public.rj512_int_array(p->'training_hours',168,1),
   meeting_hours=public.rj512_int_array(p->'meeting_hours',168,1),
   qualification_days=public.rj512_int_array(p->'qualification_days',365,0),
   equipment_days=public.rj512_int_array(p->'equipment_days',365,0),
   inspection_days=public.rj512_int_array(p->'inspection_days',90,0),
   weekly_maintenance=(p->>'weekly_maintenance')::boolean,
   weekly_reviews=(p->>'weekly_reviews')::boolean
  where department_id=d;
 end if;
 select * into s from public.rj512_settings where department_id=d;
 return to_jsonb(s);
end $$;

-- Compute currently relevant reminders. Never include restricted calendar events,
-- external departments' training, clinical data, or event cancellation notices.
create or replace view public.rj512_candidates as
with cfg as (
 select d.id department_id,
 coalesce(s.training_hours,array[24,1]) training_hours,
 coalesce(s.meeting_hours,array[24,1]) meeting_hours,
 coalesce(s.qualification_days,array[90,60,30,7,0]) qualification_days,
 coalesce(s.equipment_days,array[90,60,30,0]) equipment_days,
 coalesce(s.inspection_days,array[7,0]) inspection_days,
 coalesce(s.weekly_maintenance,true) weekly_maintenance,
 coalesce(s.weekly_reviews,true) weekly_reviews
 from public.departments d left join public.rj512_settings s on s.department_id=d.id
 where d.verified and d.archived_at is null and coalesce(s.enabled,true)
), ev as (
 select t.department_id,'training'::text kind,t.id,t.title,t.starts_at,c.training_hours intervals
 from public.rj_training_events t join cfg c on c.department_id=t.department_id
 where not t.cancelled and public.rj_module(t.department_id,'training_calendar') and t.starts_at>now()
 union all
 select s.department_id,'session',s.id,s.title,s.starts_at,c.meeting_hours
 from public.rj_sessions s join cfg c on c.department_id=s.department_id
 where not s.cancelled and public.rj_module(s.department_id,'attendance') and s.starts_at>now()
 union all
 select e.department_id,'calendar',e.id,e.title,e.starts_at,c.meeting_hours
 from public.rj_calendar_events e join cfg c on c.department_id=e.department_id
 where not e.cancelled and e.audience='all' and public.rj_module(e.department_id,'training_calendar') and e.starts_at>now()
), deadlines as (
 select q.department_id,'qualification'::text kind,q.id::text source,
 q.user_id subject_id,'qualifications'::text perm,
 'Qualification: '||q.title title,q.expires_on::date due,c.qualification_days intervals
 from public.rj_qualifications q join cfg c on c.department_id=q.department_id
 join public.memberships m on m.department_id=q.department_id and m.user_id=q.user_id and m.status='active'
 where q.status='verified' and q.expires_on is not null and public.rj_module(q.department_id,'personnel')
 union all
 select a.department_id,'equipment',a.id::text,case when a.returned_on is null then a.user_id else null end,
 'equipment','Equipment replacement: '||a.item,a.replacement_on::date,c.equipment_days
 from public.rj_issued_equipment a join cfg c on c.department_id=a.department_id
 where a.condition<>'Retired' and a.replacement_on is not null and public.rj_module(a.department_id,'inventory')
 union all
 select a.department_id,'equipment_inspection',a.id::text,case when a.returned_on is null then a.user_id else null end,
 'equipment','Equipment inspection: '||a.item,a.inspection_due::date,c.equipment_days
 from public.rj_issued_equipment a join cfg c on c.department_id=a.department_id
 where a.condition<>'Retired' and a.inspection_due is not null and public.rj_module(a.department_id,'inventory')
 union all
 select a.department_id,'apparatus',a.id::text||':'||coalesce(i.inspected_at::text,'never'),
 null::uuid,'equipment','Apparatus inspection: '||a.unit_number,
 case when i.inspected_at is null then date '1900-01-01'
 when i.result<>'pass' then i.inspected_at::date
 else i.inspected_at::date+a.inspection_interval::integer end,c.inspection_days
 from public.rj_apparatus a join cfg c on c.department_id=a.department_id
 left join lateral (select x.inspected_at,x.result from public.rj_apparatus_inspections x
 where x.department_id=a.department_id and x.apparatus_id=a.id order by x.inspected_at desc limit 1) i on true
 where a.status<>'Retired' and public.rj_module(a.department_id,'apparatus') and public.rj_module(a.department_id,'inspections')
), weekly as (
 select c.department_id,'maintenance'::text kind,'equipment'::text perm,'Open maintenance work orders'::text title,count(*) n
 from cfg c join public.rj_maintenance_orders a on a.department_id=c.department_id
 where c.weekly_maintenance and public.rj_module(c.department_id,'maintenance') and a.status not in ('Resolved','Cancelled')
 group by c.department_id
 union all
 select c.department_id,'training_review','training','Manual training records awaiting review',count(*)
 from cfg c join public.rj_manual_training m on m.department_id=c.department_id
 where c.weekly_reviews and public.rj_module(c.department_id,'training_records') and m.status='pending'
 group by c.department_id
 union all
 select c.department_id,'training_attendance','training','Training arrivals awaiting verification',count(*)
 from cfg c join public.rj_training_events e on e.department_id=c.department_id
 join public.rj_training_checkins a on a.event_id=e.id
 where c.weekly_reviews and public.rj_module(c.department_id,'training_records') and public.rj_module(c.department_id,'training_calendar')
 and not e.cancelled and e.starts_at<=now() and not exists(
 select 1 from public.rj_training_records r where r.event_id=e.id and r.user_id=a.user_id)
 group by c.department_id
 union all
 select c.department_id,'call_review','attendance','Incident attendance awaiting review',count(*)
 from cfg c join public.rj_calls e on e.department_id=c.department_id
 join public.rj_call_submissions a on a.call_id=e.id
 where c.weekly_reviews and public.rj_module(c.department_id,'calls') and not e.cancelled and a.status='pending'
 group by c.department_id
 union all
 select c.department_id,'qualification_review','qualifications','Qualifications awaiting review',count(*)
 from cfg c join public.rj_qualifications q on q.department_id=c.department_id
 where c.weekly_reviews and public.rj_module(c.department_id,'personnel') and q.status='pending'
 group by c.department_id
)
select e.department_id,e.kind,e.kind||':'||e.id::text||':'||extract(epoch from e.starts_at)::text||':'||s.step::text notice_key,
 null::uuid subject_id,null::text perm,
 e.title,'Scheduled start: '||to_char(e.starts_at at time zone 'UTC','YYYY-MM-DD HH24:MI')||' UTC' body,
 e.starts_at event_at
from ev e cross join lateral (select min(h) step from unnest(e.intervals) h
 where e.starts_at<=now()+make_interval(hours=>h)) s where s.step is not null
union all
select a.department_id,a.kind,a.kind||':'||a.source||':'||a.due::text||':'||s.step::text,
 a.subject_id,a.perm,a.title,
 case when a.due=date '1900-01-01' and a.kind='apparatus' then 'No prior inspection recorded'
 else (case when a.due<current_date then 'Overdue since ' when a.due=current_date then 'Due today: ' else 'Due: ' end)||a.due::text end,
 null::timestamptz
from deadlines a cross join lateral (select min(i) step from unnest(a.intervals) i
 where (i>0 and a.due>current_date and a.due<=current_date+i) or (i=0 and a.due<=current_date)) s
where s.step is not null
union all
select w.department_id,w.kind,w.kind||':'||date_trunc('week',now() at time zone 'UTC')::date::text,
 null::uuid,w.perm,w.title,w.n::text||' outstanding — review the relevant module.',null::timestamptz
from weekly w where w.n>0;
revoke all on public.rj512_candidates from public,anon,authenticated;

-- Schedule independent of the app. The same milestone is inserted only once;
-- changing a scheduled start or due date gives a new key. No expired/cancelled
-- candidate is surfaced to the member.
create or replace function public.rj512_tick()
returns void language plpgsql security definer set search_path='' set timezone='UTC' as $$
begin
 perform pg_advisory_xact_lock(hashtext('rj512-reminders'));
 insert into public.rj512_queue(department_id,notice_key)
 select department_id,notice_key from public.rj512_candidates
 on conflict do nothing;
 delete from public.rj512_queue q where q.created_at<now()-interval '90 days'
 and not exists(select 1 from public.rj512_candidates c where c.department_id=q.department_id and c.notice_key=q.notice_key);
end $$;

-- Only current active department membership, correct module and officer permission
-- or the subject of their OWN qualification/equipment record can see a reminder.
create or replace function public.rj512_visible(d uuid)
returns table(notice_key text,kind text,title text,body text,event_at timestamptz,created_at timestamptz,read_at timestamptz)
language plpgsql stable security definer set search_path='' set timezone='UTC' as $$
begin
 if auth.uid() is null or public.is_member(d) is distinct from true
 or not exists(select 1 from public.departments x where x.id=d and x.verified and x.archived_at is null)
 then raise exception 'Department membership required'; end if;
 return query select c.notice_key::text,c.kind::text,c.title::text,c.body::text,c.event_at::timestamptz,q.created_at,r.read_at
 from public.rj512_candidates c join public.rj512_queue q
 on q.department_id=c.department_id and q.notice_key=c.notice_key
 left join public.rj512_reads r on r.department_id=q.department_id and r.notice_key=q.notice_key and r.user_id=auth.uid()
 where c.department_id=d and (c.perm is null or c.subject_id=auth.uid()
 or public.is_admin(d) or public.rj_can(d,c.perm));
end $$;
create or replace function public.rj512_list(d uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 with r as materialized (select * from public.rj512_visible(d))
 select jsonb_build_object('unread',(select count(*) from r where read_at is null),'items',
 coalesce((select jsonb_agg(to_jsonb(t) order by t.read_at nulls first,t.created_at desc)
 from (select * from r order by read_at nulls first,created_at desc,notice_key limit 500) t),'[]'::jsonb))
$$;
create or replace function public.rj512_read(d uuid,k text default null)
returns void language sql security definer set search_path='' as $$
 insert into public.rj512_reads(department_id,notice_key,user_id)
 select d,v.notice_key,auth.uid() from public.rj512_visible(d) v
 where (k is null or v.notice_key=k) and v.read_at is null
 on conflict do nothing
$$;
revoke all on function public.rj512_tick(),public.rj512_int_array(jsonb,integer,integer),public.rj512_visible(uuid),
 public.rj512_config(uuid,jsonb),public.rj512_list(uuid),public.rj512_read(uuid,text) from public,anon,authenticated;
grant execute on function public.rj512_config(uuid,jsonb),public.rj512_list(uuid),public.rj512_read(uuid,text) to authenticated;
-- Run once now: if a schema dependency is incompatible, the entire transaction rolls back.
select public.rj512_tick();
select cron.schedule('readyjake-reminders-512','*/5 * * * *','select public.rj512_tick();');
notify pgrst,'reload schema';
commit;
