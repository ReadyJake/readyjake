begin;
-- Founder-only usage metrics. No payment collection or quota enforcement.
create table public.rj_cost_settings (
 id boolean primary key default true check(id),
 monthly_cost numeric(12,2) not null default 0 check(monthly_cost>=0),
 annual_fee numeric(12,2) not null default 120 check(annual_fee>=0),
 storage_warning_mb integer not null default 250 check(storage_warning_mb>0),
 refresh_seconds integer not null default 10 check(refresh_seconds between 1 and 3600)
);
insert into public.rj_cost_settings default values;
create table public.rj_push_daily_usage (
 day date not null,
 department_id uuid not null,
 jobs bigint not null default 0,
 primary key(day,department_id)
);
alter table public.rj_cost_settings enable row level security;
alter table public.rj_push_daily_usage enable row level security;
revoke all on public.rj_cost_settings,public.rj_push_daily_usage from public,anon,authenticated;
create function public.rj_cost_push_meter() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.rj_push_daily_usage(day,department_id,jobs)
 values((new.created_at at time zone 'UTC')::date,coalesce(new.department_id,'00000000-0000-0000-0000-000000000000'::uuid),1)
 on conflict(day,department_id) do update set jobs=rj_push_daily_usage.jobs+1;
 return new;
exception when others then
 raise warning 'ReadyJake usage meter failed: %',sqlstate;
 return new;
end $$;
-- Seed retained queue history and install meter under a write lock to avoid double counting.
lock table public.rj_push_jobs in share row exclusive mode;
insert into public.rj_push_daily_usage(day,department_id,jobs)
select (created_at at time zone 'UTC')::date,coalesce(department_id,'00000000-0000-0000-0000-000000000000'::uuid),count(*)
from public.rj_push_jobs group by 1,2;
create trigger rj_cost_push_meter after insert on public.rj_push_jobs for each row execute function public.rj_cost_push_meter();
create function public.rj_cost_save(c numeric,f numeric,w integer,s integer) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.rj_is_founder() then raise exception 'Not authorized'; end if;
 update public.rj_cost_settings set monthly_cost=c,annual_fee=f,storage_warning_mb=w,refresh_seconds=s where id;
end $$;
create function public.rj_cost_overview() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not public.rj_is_founder() then raise exception 'Not authorized'; end if;
 with files as (
 select case when o.bucket_id in ('rj-documents','rj-minutes') then split_part(o.name,'/',1)
 when split_part(o.name,'/',1)='qualification' then q.department_id::text
 when split_part(o.name,'/',1)='training' then t.department_id::text end as dept,
 case when o.metadata->>'size' ~ '^[0-9]{1,18}$' then (o.metadata->>'size')::numeric else null end as bytes
 from storage.objects o
 left join public.rj_qualifications q on o.bucket_id='rj-evidence' and split_part(o.name,'/',1)='qualification' and q.id::text=split_part(o.name,'/',2)
 left join public.rj_manual_training t on o.bucket_id='rj-evidence' and split_part(o.name,'/',1)='training' and t.id::text=split_part(o.name,'/',2)
 where o.bucket_id in ('rj-documents','rj-minutes','rj-evidence')
 ), f as (select dept,count(*) files,coalesce(sum(bytes),0) bytes,count(*) filter(where bytes is null) unknown_sizes from files group by dept),
 p as (select department_id,sum(jobs) jobs from public.rj_push_daily_usage where day>=date_trunc('month',now() at time zone 'UTC')::date group by department_id),
 rows as (select d.name,d.state,d.verified and d.archived_at is null as active,
 (select count(*) from public.memberships m where m.department_id=d.id and m.status='active') members,
 (select count(*) from public.rj_station_displays v where v.department_id=d.id and not v.revoked) displays,
 coalesce(f.files,0) files,coalesce(f.bytes,0) bytes,coalesce(f.unknown_sizes,0) unknown_sizes,coalesce(p.jobs,0) push_jobs
 from public.departments d left join f on f.dept=d.id::text left join p on p.department_id=d.id)
 select jsonb_build_object('settings',(select to_jsonb(s)-'id' from public.rj_cost_settings s where id),
 'departments',coalesce((select jsonb_agg(to_jsonb(r) order by r.name) from rows r),'[]'::jsonb),
 'storage_bytes',(select coalesce(sum(bytes),0) from files), 'storage_unknown_sizes',(select count(*) from files where bytes is null),
 'unallocated_bytes',(select coalesce(sum(bytes),0) from files where dept is null or not exists(select 1 from public.departments d where d.id::text=files.dept)),
 'push_jobs',(select coalesce(sum(jobs),0) from p),
 'unallocated_push_jobs',(select coalesce(sum(jobs),0) from p where not exists(select 1 from public.departments d where d.id=p.department_id)),
 'enabled_devices',(select count(*) from public.rj_push_devices where enabled),
 'pending_jobs',(select count(*) from public.rj_push_jobs where completed_at is null and expires_at>now()),
 'meter_start',(select min(day) from public.rj_push_daily_usage), 'as_of',now()) into result;
 return result;
end $$;
revoke all on function public.rj_cost_push_meter(),public.rj_cost_save(numeric,numeric,integer,integer),public.rj_cost_overview() from public,anon,authenticated;
grant execute on function public.rj_cost_save(numeric,numeric,integer,integer),public.rj_cost_overview() to authenticated;
commit;
