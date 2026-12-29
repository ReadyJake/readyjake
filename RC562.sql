-- RC562 — availability-only push reminders using the existing push Worker.
-- Requires RC552, RC542 time zone helper, and working ReadyJake Web Push/pg_cron.
begin;
set local lock_timeout='10s';

create table if not exists public.rj562_preferences(
 user_id uuid primary key references auth.users(id) on delete cascade,
 daily_enabled boolean not null default true,
 expiry_enabled boolean not null default true,
 daily_time time not null default '07:00',
 zone text not null
);
create table if not exists public.rj562_events(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 department_id uuid references public.departments(id) on delete cascade,
 category text not null check(category in ('availability_daily','availability_expired')),
 dedup_key text not null,
 due_at timestamptz not null,
 expires_at timestamptz not null,
 unique(user_id,category,dedup_key)
);
create index if not exists rj562_current_ends on public.rj552_current(ends_at);
create index if not exists rj562_plans_ends on public.rj552_plans(ends_at);
alter table public.rj562_preferences enable row level security;
alter table public.rj562_events enable row level security;
revoke all on public.rj562_preferences,public.rj562_events from public,anon,authenticated;
-- Retain the installed category constraint, including all existing alert types.
do $$
declare old_condition text;
begin
 select pg_get_expr(c.conbin,c.conrelid) into old_condition from pg_constraint c
 where c.conrelid='public.rj_push_jobs'::regclass and c.conname='rj_push_jobs_category_check';
 if old_condition is null then raise exception 'Existing push category constraint missing';end if;
 if position('availability_daily' in old_condition)=0 then
  execute 'alter table public.rj_push_jobs drop constraint rj_push_jobs_category_check';
  execute format('alter table public.rj_push_jobs add constraint rj_push_jobs_category_check check ((%s) or category in (''availability_daily'',''availability_expired''))',old_condition);
 end if;
end $$;

create or replace function public.rj562_default_zone(u uuid)
returns text language sql stable security definer set search_path='' as $$
 select coalesce((select public.rj542_zone(m.department_id) from public.memberships m
 join public.departments d on d.id=m.department_id where m.user_id=u and m.status='active' and d.verified and d.archived_at is null
 order by m.department_id limit 1),'UTC')
$$;
create or replace function public.rj562_get()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid();p public.rj562_preferences%rowtype;
begin
 if u is null then raise exception 'Sign in required' using errcode='42501';end if;
 select * into p from public.rj562_preferences where user_id=u;
 return jsonb_build_object('daily_enabled',coalesce(p.daily_enabled,true),
 'expiry_enabled',coalesce(p.expiry_enabled,true),'daily_time',left(coalesce(p.daily_time,'07:00'::time)::text,5),
 'zone',coalesce(p.zone,public.rj562_default_zone(u)),
 'devices',(select count(*) from public.rj_push_devices v where v.user_id=u and v.enabled));
end $$;
create or replace function public.rj562_set(daily boolean,expiry boolean,t time,z text)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null then raise exception 'Sign in required' using errcode='42501';end if;
 if daily is null or expiry is null or t is null or t='24:00'::time or z is null or length(z)>100
 or not exists(select 1 from pg_catalog.pg_timezone_names n where n.name=z) then raise exception 'Enter a valid daily time and time zone';end if;
 insert into public.rj562_preferences(user_id,daily_enabled,expiry_enabled,daily_time,zone) values(u,daily,expiry,t,z)
 on conflict(user_id) do update set daily_enabled=excluded.daily_enabled,expiry_enabled=excluded.expiry_enabled,daily_time=excluded.daily_time,zone=excluded.zone;
end $$;

-- Only generate reminders for active members with registered push devices.
-- Daily reminders are once per account/local day, not once per department.
-- Expiry reminders are once per window/department and only for an unfilled status.
create or replace function public.rj562_enqueue()
returns void language plpgsql security definer set search_path='' as $$
declare ts timestamptz:=now();
begin
 with eligible as (
  select distinct m.user_id from public.memberships m join public.departments dep on dep.id=m.department_id
  where m.status='active' and dep.verified and dep.archived_at is null
  and exists(select 1 from public.rj_push_devices v where v.user_id=m.user_id and v.enabled)
 ), settings as (
  select e.user_id,coalesce(p.daily_enabled,true) daily_enabled,coalesce(p.daily_time,'07:00'::time) daily_time,
    coalesce(p.zone,public.rj562_default_zone(e.user_id)) zone
  from eligible e left join public.rj562_preferences p on p.user_id=e.user_id
 ), due as (
  select s.user_id, (ts at time zone s.zone)::date local_date,
    (((ts at time zone s.zone)::date+s.daily_time) at time zone s.zone) due_at
  from settings s where s.daily_enabled
 ), inserted as (
  insert into public.rj562_events(user_id,category,dedup_key,due_at,expires_at)
  select a.user_id,'availability_daily',a.local_date::text,a.due_at,a.due_at+interval '1 hour'
  from due a where a.due_at<=ts and a.due_at>ts-interval '30 minutes'
  on conflict(user_id,category,dedup_key) do nothing returning *
 )
 insert into public.rj_push_jobs(device_id,category,source_id,department_id,expires_at)
 select v.id,e.category,e.id,null,e.expires_at from inserted e join public.rj_push_devices v on v.user_id=e.user_id and v.enabled
 where true on conflict(device_id,category,source_id) do nothing;

 with ended as (
  select c.department_id,c.user_id,c.ends_at from public.rj552_current c
  where c.ends_at<=ts and c.ends_at>ts-interval '15 minutes'
  union
  select p.department_id,p.user_id,p.ends_at from public.rj552_plans p
  where p.ends_at<=ts and p.ends_at>ts-interval '15 minutes'
  and not exists(select 1 from public.rj552_current c where c.department_id=p.department_id and c.user_id=p.user_id and c.starts_at<p.ends_at and c.ends_at>=p.ends_at)
 ), eligible as (
  select distinct on (e.department_id,e.user_id) e.department_id,e.user_id,e.ends_at
  from ended e join public.departments dep on dep.id=e.department_id
  join public.memberships m on m.department_id=e.department_id and m.user_id=e.user_id and m.status='active'
  left join public.rj562_preferences prefs on prefs.user_id=e.user_id
  where dep.verified and dep.archived_at is null and coalesce(prefs.expiry_enabled,true)
  and exists(select 1 from public.rj_push_devices v where v.user_id=e.user_id and v.enabled)
  and not exists(select 1 from public.rj552_current c where c.department_id=e.department_id and c.user_id=e.user_id and c.starts_at<=ts and c.ends_at>ts)
  and not exists(select 1 from public.rj552_plans p where p.department_id=e.department_id and p.user_id=e.user_id and p.starts_at<=ts and p.ends_at>ts)
  order by e.department_id,e.user_id,e.ends_at desc
 ), inserted as (
  insert into public.rj562_events(user_id,department_id,category,dedup_key,due_at,expires_at)
  select a.user_id,a.department_id,'availability_expired',a.department_id::text||':'||extract(epoch from a.ends_at)::text,a.ends_at,a.ends_at+interval '30 minutes'
  from eligible a
  on conflict(user_id,category,dedup_key) do nothing returning *
 )
 insert into public.rj_push_jobs(device_id,category,source_id,department_id,expires_at)
 select v.id,e.category,e.id,e.department_id,e.expires_at from inserted e join public.rj_push_devices v on v.user_id=e.user_id and v.enabled
 where true on conflict(device_id,category,source_id) do nothing;
 delete from public.rj562_events where expires_at<ts-interval '14 days';
end $$;

-- Preserve the active version of the existing push claim RPC. It may contain
-- newer permission checks for messages, approved users, expirations, etc.
-- The unchanged Cloudflare Worker still calls rj_push_claim and rj_push_finish.
do $$
begin
 if to_regprocedure('public.rj562_push_claim_existing()') is null then
  if to_regprocedure('public.rj_push_claim()') is null then raise exception 'Existing push claim function missing';end if;
  alter function public.rj_push_claim() rename to rj562_push_claim_existing;
 end if;
end $$;
revoke all on function public.rj562_push_claim_existing() from public,anon,authenticated,service_role;
create or replace function public.rj_push_claim()
returns table(job_id uuid,lease_id uuid,endpoint text,p256dh text,auth_key text,category text)
language plpgsql security definer set search_path='' as $$
declare used integer:=0;
begin
 -- Existing push categories retain their original authorization and priority.
 return query select * from public.rj562_push_claim_existing();
 get diagnostics used=row_count;
 if used>=20 then return;end if;
 return query
 with picked as (
  select j.id from public.rj_push_jobs j join public.rj_push_devices v on v.id=j.device_id
  join public.rj562_events e on e.id=j.source_id and e.category=j.category and e.user_id=v.user_id
  left join public.rj562_preferences p on p.user_id=v.user_id
  where j.category in ('availability_daily','availability_expired') and j.completed_at is null and j.available_at<=now()
  and j.expires_at>now() and e.expires_at>now() and j.attempts<5 and v.enabled
  and exists(select 1 from public.memberships m join public.departments d on d.id=m.department_id
   where m.user_id=v.user_id and m.status='active' and d.verified and d.archived_at is null and (e.department_id is null or m.department_id=e.department_id))
  and (
   (j.category='availability_daily' and coalesce(p.daily_enabled,true))
   or (j.category='availability_expired' and coalesce(p.expiry_enabled,true)
    -- A replacement status or a deleted originating block invalidates a pending reminder.
    and (exists(select 1 from public.rj552_current c where c.department_id=e.department_id and c.user_id=e.user_id and c.ends_at=e.due_at)
      or exists(select 1 from public.rj552_plans a where a.department_id=e.department_id and a.user_id=e.user_id and a.ends_at=e.due_at))
    and not exists(select 1 from public.rj552_current c where c.department_id=e.department_id and c.user_id=e.user_id and c.starts_at<=now() and c.ends_at>now())
    and not exists(select 1 from public.rj552_plans a where a.department_id=e.department_id and a.user_id=e.user_id and a.starts_at<=now() and a.ends_at>now())
   )
  )
  order by case j.category when 'availability_expired' then 0 else 1 end,j.created_at
  limit (20-used) for update of j skip locked
 ), leased as (
  update public.rj_push_jobs j set lease=gen_random_uuid(),attempts=j.attempts+1,available_at=now()+interval '10 minutes'
  from picked p where j.id=p.id returning j.*
 )
 select l.id,l.lease,v.endpoint,v.p256dh,v.auth_key,l.category from leased l join public.rj_push_devices v on v.id=l.device_id;
end $$;
revoke all on function public.rj562_default_zone(uuid),public.rj562_enqueue(),public.rj562_get(),public.rj562_set(boolean,boolean,time,text),public.rj_push_claim() from public,anon,authenticated;
grant execute on function public.rj562_get(),public.rj562_set(boolean,boolean,time,text) to authenticated;
grant execute on function public.rj_push_claim() to service_role;
select cron.schedule('readyjake-availability-reminders-562','* * * * *','select public.rj562_enqueue();');
notify pgrst,'reload schema';
commit;
select 'RC562 availability reminder scheduler installed' as status,
 to_regprocedure('public.rj562_enqueue()') is not null as reminder_function,
 exists(select 1 from cron.job where jobname='readyjake-availability-reminders-562' and active) as reminder_schedule_active;
