-- RC552: department-scoped self-reported availability and forecast.
-- No dispatch, notification, assignment, or incident attendance changes.
begin;
set local lock_timeout='10s';
create table if not exists public.rj552_current (
 department_id uuid not null references public.departments(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 status text not null check(status in ('available','unavailable','delayed','work','home','standby')),
 starts_at timestamptz not null, ends_at timestamptz not null,
 primary key(department_id,user_id),check(ends_at>starts_at and ends_at<=starts_at+interval '24 hours')
);
create table if not exists public.rj552_plans (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null references public.departments(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 status text not null check(status in ('available','unavailable','delayed','work','home','standby')),
 starts_at timestamptz not null, ends_at timestamptz not null,
 check(ends_at>starts_at and ends_at<=starts_at+interval '7 days')
);
create index if not exists rj552_plans_department_time on public.rj552_plans(department_id,starts_at,ends_at);
create index if not exists rj552_plans_owner on public.rj552_plans(department_id,user_id);
alter table public.rj552_current enable row level security;
alter table public.rj552_plans enable row level security;
revoke all on public.rj552_current,public.rj552_plans from public,anon,authenticated;
create or replace function public.rj552_check(d uuid)
returns void language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(
  select 1 from public.memberships m join public.departments dep on dep.id=m.department_id
  where m.department_id=d and m.user_id=auth.uid() and m.status='active' and dep.verified and dep.archived_at is null
 ) then raise exception 'Active department membership required' using errcode='42501';end if;
end $$;
create or replace function public.rj552_set(d uuid,s text,h integer)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.rj552_check(d);
 if s is null or s not in ('available','unavailable','delayed','work','home','standby') or h is null or h not in (1,2,4,8,12,24) then raise exception 'Choose a valid status and duration';end if;
 insert into public.rj552_current(department_id,user_id,status,starts_at,ends_at)
 values(d,auth.uid(),s,now(),now()+make_interval(hours=>h))
 on conflict(department_id,user_id) do update set status=excluded.status,starts_at=excluded.starts_at,ends_at=excluded.ends_at;
end $$;
create or replace function public.rj552_clear(d uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.rj552_check(d);
 delete from public.rj552_current where department_id=d and user_id=auth.uid();
end $$;
create or replace function public.rj552_add_plan(d uuid,s text,a timestamptz,b timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare x uuid;
begin
 perform public.rj552_check(d);
 if s is null or s not in ('available','unavailable','delayed','work','home','standby') or a is null or b is null
 or a<now()-interval '5 minutes' or a>now()+interval '30 days' or b<=greatest(a,now()) or b>a+interval '7 days'
 then raise exception 'Choose a future time window of up to seven days, starting within 30 days';end if;
 -- Serialize same-member plan mutations; overlap is not silently overwritten.
 perform 1 from public.memberships where department_id=d and user_id=auth.uid() and status='active' for update;
 if not found then raise exception 'Active department membership required';end if;
 if exists(select 1 from public.rj552_plans p where p.department_id=d and p.user_id=auth.uid() and p.starts_at<b and p.ends_at>greatest(a,now())) then
  raise exception 'Overlapping availability window. Remove or change the existing window first.';end if;
 if (select count(*) from public.rj552_plans p where p.department_id=d and p.user_id=auth.uid() and p.ends_at>now())>=100 then
  raise exception 'Maximum 100 upcoming windows';end if;
 -- Remove only the caller's old, expired records.
 delete from public.rj552_plans where department_id=d and user_id=auth.uid() and ends_at<now()-interval '30 days';
 insert into public.rj552_plans(department_id,user_id,status,starts_at,ends_at)
 values(d,auth.uid(),s,greatest(a,now()),b) returning id into x;
 return x;
end $$;
create or replace function public.rj552_delete_plan(d uuid,i uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.rj552_check(d);
 delete from public.rj552_plans where id=i and department_id=d and user_id=auth.uid();
 if not found then raise exception 'Availability window not found';end if;
end $$;
-- Only current active department members are included. The rest of a member's
-- private profile, home/work location and other departments are never returned.
create or replace function public.rj552_snapshot(d uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform public.rj552_check(d);
 return jsonb_build_object(
  'as_of',now(),
  'roster',coalesce((select jsonb_agg(jsonb_build_object('user_id',m.user_id,'name',coalesce(nullif(p.display_name,''),'Member')) order by p.display_name,m.user_id)
   from public.memberships m left join public.profiles p on p.id=m.user_id
   where m.department_id=d and m.status='active'),'[]'::jsonb),
  'current',coalesce((select jsonb_agg(jsonb_build_object('user_id',c.user_id,'status',c.status,'starts_at',c.starts_at,'ends_at',c.ends_at))
   from public.rj552_current c join public.memberships m on m.department_id=c.department_id and m.user_id=c.user_id and m.status='active'
   where c.department_id=d and c.ends_at>now()),'[]'::jsonb),
  'plans',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'user_id',p.user_id,'status',p.status,'starts_at',p.starts_at,'ends_at',p.ends_at) order by p.starts_at)
   from public.rj552_plans p join public.memberships m on m.department_id=p.department_id and m.user_id=p.user_id and m.status='active'
   where p.department_id=d and p.ends_at>now() and (p.starts_at<now()+interval '7 days' or p.user_id=auth.uid())),'[]'::jsonb)
 );
end $$;
revoke all on function public.rj552_check(uuid),public.rj552_set(uuid,text,integer),public.rj552_clear(uuid),public.rj552_add_plan(uuid,text,timestamptz,timestamptz),public.rj552_delete_plan(uuid,uuid),public.rj552_snapshot(uuid) from public,anon,authenticated;
grant execute on function public.rj552_set(uuid,text,integer),public.rj552_clear(uuid),public.rj552_add_plan(uuid,text,timestamptz,timestamptz),public.rj552_delete_plan(uuid,uuid),public.rj552_snapshot(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
select 'RC552 availability and readiness forecast installed' as status;
