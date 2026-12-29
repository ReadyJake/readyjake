-- RC559 — department-scoped live staffing for registered station displays.
-- Prerequisites: RC552 availability, RC553 readiness targets.
begin;
create or replace function public.rj559_station_availability(s text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare d uuid; target integer; result jsonb; ts timestamptz:=now();
begin
 -- A station display uses its existing private bearer link, not a member
 -- session. Never accept a department ID from an unauthenticated caller.
 if s is null or length(s)<16 or length(s)>512 then return null; end if;
 select sd.department_id into d
 from public.rj_station_displays sd join public.departments dep on dep.id=sd.department_id
 where sd.secret::text=s and sd.revoked=false and dep.verified=true and dep.archived_at is null
 limit 1;
 if d is null then return null; end if;
 select t.personnel into target from public.rj553_targets t
 where t.department_id=d and t.kind='general';
 with roster as (
  select coalesce(nullif(p.display_name,''),'Member') as name,
   coalesce(c.status,plan.status,'unknown') as status
  from public.memberships m
  left join public.profiles p on p.id=m.user_id
  left join public.rj552_current c on c.department_id=m.department_id and c.user_id=m.user_id and c.starts_at<=ts and c.ends_at>ts
  left join lateral (
   select a.status from public.rj552_plans a
   where a.department_id=m.department_id and a.user_id=m.user_id and a.starts_at<=ts and a.ends_at>ts
   order by a.starts_at desc limit 1
  ) plan on true
  where m.department_id=d and m.status='active'
 ), grouped as (
  select status,jsonb_agg(name order by name) as names,count(*) as n
  from roster group by status
 )
 select jsonb_build_object(
  'as_of',ts,'general_target',target,
  'counts',jsonb_build_object(
   'initial',count(*) filter(where status in ('available','home','work')),
   'delayed',count(*) filter(where status='delayed'),
   'standby',count(*) filter(where status='standby'),
   'unavailable',count(*) filter(where status='unavailable'),
   'unknown',count(*) filter(where status='unknown')
  ),
  'groups',coalesce((select jsonb_agg(jsonb_build_object('status',g.status,'names',g.names,'count',g.n)) from grouped g),'[]'::jsonb)
 ) into result from roster;
 -- Names and current status only: no user IDs, phone numbers, addresses,
 -- future schedules, status expiration details, credential/incident data.
 return result;
end $$;
revoke all on function public.rj559_station_availability(text) from public,anon,authenticated;
grant execute on function public.rj559_station_availability(text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
select 'RC559 station response availability installed' as status;
