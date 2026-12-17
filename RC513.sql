-- RC513: permission-filtered officer dashboard. Read-only operational summary.
-- Requires RC505 readiness feed and RC511 managed profiles.
begin;
set local lock_timeout='10s';
create or replace function public.rj513_command(d uuid)
returns jsonb language plpgsql stable security definer
set search_path='' set timezone='UTC' as $$
declare
 actor uuid:=auth.uid();
 result jsonb:=jsonb_build_object('as_of',now(),'year',extract(year from now())::integer);
 v jsonb;
 y date:=date_trunc('year',now())::date;
 train boolean;
 attend boolean;
 qual boolean;
 equip boolean;
 admin boolean;
begin
 if actor is null or public.is_member(d) is distinct from true
 or not exists(select 1 from public.memberships m where m.department_id=d and m.user_id=actor and m.status='active')
 or not exists(select 1 from public.departments t where t.id=d and t.verified and t.archived_at is null)
 then raise exception 'Active department membership required'; end if;
 admin:=coalesce(public.is_admin(d),false);
 if not admin and not exists(select 1 from public.rj_officer_permissions p where p.department_id=d and p.user_id=actor)
 then raise exception 'Officer access required'; end if;
 train:=admin or coalesce(public.rj_can(d,'training'),false);
 attend:=admin or coalesce(public.rj_can(d,'attendance'),false);
 qual:=admin or coalesce(public.rj_can(d,'qualifications'),false);
 equip:=admin or coalesce(public.rj_can(d,'equipment'),false);

 if public.rj_module(d,'personnel') and (admin or train or attend or qual or equip) then
  select jsonb_build_object('active',count(*),
   'managed',count(*) filter(where p.department_managed),
   'registered',count(*) filter(where not p.department_managed))
  into v from public.memberships m join public.profiles p on p.id=m.user_id
  where m.department_id=d and m.status='active';
  result:=result||jsonb_build_object('personnel',v);
 end if;

 if public.rj_module(d,'apparatus') then
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'unit',a.unit_number,'name',a.name,'status',a.status)
  order by a.unit_number,a.id),'[]'::jsonb) into v
  from public.rj_apparatus a where a.department_id=d and a.status<>'Retired';
  result:=result||jsonb_build_object('apparatus',v,'alerts',public.rj_readiness_feed_internal(d));
 end if;

 if equip and public.rj_module(d,'apparatus') and public.rj_module(d,'inspections') then
  select jsonb_build_object('due',count(*) filter(where i.inspected_at is null or i.result is distinct from 'pass'
    or i.inspected_at+a.inspection_interval*interval '1 day'<=now()))
  into v from public.rj_apparatus a
  left join lateral (select j.inspected_at,j.result from public.rj_apparatus_inspections j
    where j.department_id=d and j.apparatus_id=a.id order by j.inspected_at desc limit 1) i on true
  where a.department_id=d and a.status<>'Retired';
  result:=result||jsonb_build_object('inspections',v);
 end if;

 if equip and public.rj_module(d,'maintenance') then
  select jsonb_build_object('open',count(*),
   'urgent',count(*) filter(where o.priority='Urgent'))
  into v from public.rj_maintenance_orders o
  where o.department_id=d and o.status not in ('Resolved','Cancelled');
  result:=result||jsonb_build_object('maintenance',v);
 end if;

 if equip and public.rj_module(d,'inventory') then
  select jsonb_build_object('overdue',count(*) filter(where a.replacement_on<current_date),
   'replacement_due',count(*) filter(where a.replacement_on between current_date and current_date+90),
   'inspection_due',count(*) filter(where a.inspection_due<=current_date))
  into v from public.rj_issued_equipment a
  where a.department_id=d and a.condition<>'Retired';
  result:=result||jsonb_build_object('equipment',v);
 end if;

 if qual and public.rj_module(d,'personnel') then
  select jsonb_build_object(
   'pending',count(*) filter(where q.status='pending'),
   'expired',count(*) filter(where q.status='verified' and q.expires_on<current_date),
   'expiring',count(*) filter(where q.status='verified' and q.expires_on between current_date and current_date+90)
  ) into v from public.rj_qualifications q
  join public.memberships m on m.department_id=q.department_id and m.user_id=q.user_id and m.status='active'
  where q.department_id=d;
  result:=result||jsonb_build_object('qualifications',v);
 end if;

 if attend and public.rj_module(d,'calls') then
  select jsonb_build_object(
   'ytd',count(*) filter(where c.started_at>=(y::timestamp at time zone 'UTC') and c.started_at<=now()),
   'pending',(select count(*) from public.rj_call_submissions s join public.rj_calls j on j.id=s.call_id
   where j.department_id=d and not j.cancelled and s.status='pending')
  ) into v from public.rj_calls c where c.department_id=d and not c.cancelled;
  result:=result||jsonb_build_object('calls',v);
 end if;

 if train and public.rj_module(d,'training_records') then
  select jsonb_build_object('pending_manual',count(*) filter(where m.status='pending'),
   'minutes',coalesce(sum(m.minutes) filter(where m.status='verified' and m.completed_on between y and current_date),0))
  into v from public.rj_manual_training m where m.department_id=d;
  result:=result||jsonb_build_object('manual_training',v);
 end if;

 if train and public.rj_module(d,'training_calendar') and public.rj_module(d,'training_records') then
  select jsonb_build_object(
   'minutes',coalesce((select sum(r.minutes) from public.rj_training_records r join public.rj_training_events e on e.id=r.event_id
    where e.department_id=d and not e.cancelled and e.starts_at>=(y::timestamp at time zone 'UTC') and e.starts_at<=now()),0),
   'pending_arrivals',(select count(*) from public.rj_training_checkins a join public.rj_training_events e on e.id=a.event_id
    where e.department_id=d and not e.cancelled and e.starts_at<=now()
    and not exists(select 1 from public.rj_training_records r where r.event_id=e.id and r.user_id=a.user_id))
  ) into v;
  result:=result||jsonb_build_object('hosted_training',v);
 end if;

 if public.rj_module(d,'training_calendar') or public.rj_module(d,'attendance') then
  select coalesce(jsonb_agg(to_jsonb(x) order by x.starts_at,x.id),'[]'::jsonb) into v from (
   select * from (
    select e.id,e.title,e.starts_at,'Training'::text category,'training'::text destination
    from public.rj_training_events e where e.department_id=d and not e.cancelled and public.rj_module(d,'training_calendar')
    union all
    select e.id,e.title,e.starts_at,e.kind::text,'attendance'::text
    from public.rj_sessions e where e.department_id=d and not e.cancelled and public.rj_module(d,'attendance')
    union all
    select e.id,e.title,e.starts_at,e.category::text,'training'::text
    from public.rj_calendar_events e where e.department_id=d and e.audience='all' and not e.cancelled and public.rj_module(d,'training_calendar')
   ) all_events where starts_at>=now() order by starts_at,id limit 8
  ) x;
  result:=result||jsonb_build_object('events',v);
 end if;

 return result;
end $$;
revoke all on function public.rj513_command(uuid) from public,anon,authenticated;
grant execute on function public.rj513_command(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
