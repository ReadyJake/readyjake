-- ReadyJake RC520 — read-only founder diagnostics.
-- Run after RC519. No cron changes, no new notifications, no operational
-- data updates. This migration creates only a restricted status RPC.
begin;
create or replace function public.rj520_health()
returns jsonb
language plpgsql stable security definer
set search_path to ''
as $$
declare
 components jsonb;
 jobs jsonb := null;
 push_summary jsonb := null;
begin
 if auth.uid() is null or not exists(
   select 1 from public.platform_founders f where f.user_id=auth.uid()
 ) then
   raise exception 'Founder access required' using errcode='42501';
 end if;
 select jsonb_agg(jsonb_build_object('name',x.label,
       'available',to_regprocedure(x.signature) is not null) order by x.ord)
 into components
 from (values
   (1,'Station readiness feed','public.rj_station_board_readiness(uuid)'),
   (2,'Automatic event QR','public.rj_event_auto_tick()'),
   (3,'Automatic reminders','public.rj512_tick()'),
   (4,'Department reporting','public.rj515_auto_reports()'),
   (5,'Bulk import','public.rj518_import(uuid,text,jsonb,boolean)'),
   (6,'Department branding','public.rj519_get_branding(uuid)'),
   (7,'Phone notification worker','public.rj_push_claim()')
 ) as x(ord,label,signature);

 -- Dynamic, fixed SQL allows deployments without pg_cron history to
 -- return useful component status; no job commands or error texts exposed.
 if to_regclass('cron.job') is not null and to_regclass('cron.job_run_details') is not null then
  begin
   execute $q$
    select coalesce(jsonb_agg(jsonb_build_object(
      'name',v.label, 'exists',j.jobid is not null, 'active',coalesce(j.active,false),
      'last_run',h.start_time, 'status',h.status
    ) order by v.ord),'[]'::jsonb)
    from (values
      (1,'readyjake-event-qr-501','Event QR generation'),
      (2,'readyjake-reminders-512','Automatic reminders'),
      (3,'readyjake-reporting-515','Automatic reports')
    ) v(ord,jobname,label)
    left join lateral (
      select a.jobid,a.active from cron.job a where a.jobname=v.jobname
      order by a.jobid desc limit 1
    ) j on true
    left join lateral (
      select r.start_time,r.status from cron.job_run_details r where r.jobid=j.jobid
      order by r.start_time desc nulls last limit 1
    ) h on true
   $q$ into jobs;
  exception when insufficient_privilege or undefined_table or undefined_column then
   jobs:=null;
  end;
 end if;

 if to_regclass('public.rj_push_jobs') is not null then
  begin
   execute $q$
    select jsonb_build_object(
      'total',count(*),
      'finalized',count(*) filter(where completed_at is not null),
      'pending',count(*) filter(where completed_at is null and expires_at>now()),
      'expired',count(*) filter(where completed_at is null and expires_at<=now())
    ) from public.rj_push_jobs
    where created_at>=now()-interval '24 hours'
   $q$ into push_summary;
  exception when insufficient_privilege or undefined_table or undefined_column then
   push_summary:=null;
  end;
 end if;
 return jsonb_build_object('checked_at',now(),'components',components,'cron',jobs,'push',push_summary);
end
$$;
revoke all on function public.rj520_health() from public,anon,authenticated;
grant execute on function public.rj520_health() to authenticated;
notify pgrst,'reload schema';
commit;
