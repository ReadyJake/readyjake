-- ReadyJake RC523–RC528 cumulative migration; requires RC522 and RC512/RC519 prerequisites.
-- No access, subscription, operational module, scheduling or push changes.
begin;
set local lock_timeout='10s';
create table if not exists public.rj523_pilot (
 department_id uuid primary key references public.departments(id) on delete cascade,
 status text not null default 'setup' check(status in ('setup','ready','pilot','paused')),
 checks jsonb not null default '{"access":false,"workflows":false,"station":false,"support":false,"procedures":false}'::jsonb,
 founder_note text not null default '' check(char_length(founder_note)<=500),
 revision integer not null default 0 check(revision>=0),
 requested_at timestamptz,
 started_at timestamptz,
 updated_at timestamptz not null default now(),
 updated_by uuid references public.profiles(id) on delete set null
);
alter table public.rj523_pilot enable row level security;
revoke all on public.rj523_pilot from public,anon,authenticated;

create or replace function public.rj523_valid_checks(c jsonb)
returns boolean language plpgsql immutable set search_path to '' as $$
begin
 if c is null or jsonb_typeof(c) is distinct from 'object' then return false; end if;
 return c ?& array['access','workflows','station','support','procedures']
 and not exists(select 1 from jsonb_each(c) e
  where e.key not in ('access','workflows','station','support','procedures')
     or jsonb_typeof(e.value) is distinct from 'boolean');
end $$;

-- Internal read of rollout metrics, no member names or contact details.
create or replace function public.rj523_snapshot(d uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare
 t public.departments%rowtype;
 p public.rj523_pilot%rowtype;
 admins bigint; members_n bigint; managed_n bigint; pending_n bigint; module_n bigint; rank_n bigint;
 c jsonb; manual_ok boolean; basics_ok boolean;
begin
 select * into t from public.departments where id=d and verified and archived_at is null;
 if not found then raise exception 'Verified active department required'; end if;
 select
  count(*) filter(where m.status='active' and m.role='admin' and not pr.department_managed),
  count(*) filter(where m.status='active' and m.role<>'admin' and not pr.department_managed),
  count(*) filter(where m.status='active' and pr.department_managed),
  count(*) filter(where m.status='pending')
 into admins,members_n,managed_n,pending_n
 from public.memberships m join public.profiles pr on pr.id=m.user_id where m.department_id=d;
 select count(*) into module_n from public.modules where department_id=d and enabled;
 select count(*) into rank_n from public.ranks where department_id=d and not archived;
 select * into p from public.rj523_pilot where department_id=d;
 c:=coalesce(p.checks,'{"access":false,"workflows":false,"station":false,"support":false,"procedures":false}'::jsonb);
 manual_ok:=public.rj523_valid_checks(c) and c @> '{"access":true,"workflows":true,"station":true,"support":true,"procedures":true}'::jsonb;
 basics_ok:=admins>0 and members_n>0 and module_n>0;
 return jsonb_build_object(
  'id',t.id,'name',t.name,'state',t.state,'code',t.code,
  'district',t.district_key,'status',coalesce(p.status,'setup'),
  'revision',coalesce(p.revision,0),'checks',c,
  'founder_note',coalesce(p.founder_note,''),'requested_at',p.requested_at,'started_at',p.started_at,
  'updated_at',p.updated_at,'admins',admins,'registered_members',members_n,'managed_members',managed_n,
  'pending_members',pending_n,'modules',module_n,'ranks',rank_n,
  'basics_ok',basics_ok,'manual_ok',manual_ok,'ready_to_request',basics_ok and manual_ok
 );
end $$;

create or replace function public.rj523_get(d uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
 if not public.rj518_admin(d) then raise exception 'Department administrator required' using errcode='42501'; end if;
 return public.rj523_snapshot(d);
end $$;

-- Department admins may save the test checklist or request founder review.
-- Pilot status never controls access; founder alone starts/pauses a pilot.
create or replace function public.rj523_save(d uuid, expected integer, c jsonb, request_review boolean)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare p public.rj523_pilot%rowtype; metrics jsonb; next_status text;
begin
 if not public.rj518_admin(d) then raise exception 'Department administrator required' using errcode='42501'; end if;
 if expected is null or expected<0 or request_review is null or public.rj523_valid_checks(c) is distinct from true then
  raise exception 'Invalid checklist';
 end if;
 insert into public.rj523_pilot(department_id) values(d) on conflict(department_id) do nothing;
 select * into p from public.rj523_pilot where department_id=d for update;
 if p.revision<>expected then raise exception 'Checklist changed. Refresh and try again'; end if;
 metrics:=public.rj523_snapshot(d);
 if request_review then
  if p.status='pilot' then raise exception 'Department is already in pilot'; end if;
  if not coalesce((metrics->>'basics_ok')::boolean,false)
  or not (c @> '{"access":true,"workflows":true,"station":true,"support":true,"procedures":true}'::jsonb)
  then raise exception 'Complete the required setup and tests before requesting review'; end if;
  next_status:='ready';
 else
  -- Editing a submitted checklist withdraws its pending readiness request.
  next_status:=case when p.status='ready' then 'setup' else p.status end;
 end if;
 update public.rj523_pilot set checks=c,status=next_status,
  requested_at=case when request_review then now() when p.status='ready' and not request_review then null else p.requested_at end,
  revision=p.revision+1,updated_at=now(),updated_by=auth.uid()
 where department_id=d;
 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'beta pilot checklist updated',jsonb_build_object('status',next_status,'requested_review',request_review));
 return public.rj523_snapshot(d);
end $$;

-- The review queue is founder-only. Up to 100 verified departments per page.
create or replace function public.rj523_founder_list(s text default 'all', after_name text default null, after_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare result jsonb; n integer; totals jsonb;
begin
 if not public.rj522_founder() then raise exception 'Founder access required' using errcode='42501'; end if;
 if s is null or s not in ('all','setup','ready','pilot','paused') or ((after_name is null)<>(after_id is null)) then raise exception 'Invalid rollout filter'; end if;
 select coalesce(jsonb_object_agg(x.status,x.n),'{}'::jsonb) into totals
 from (select coalesce(p.status,'setup') status,count(*) n from public.departments d
  left join public.rj523_pilot p on p.department_id=d.id where d.verified and d.archived_at is null group by 1) x;
 select coalesce(jsonb_agg(public.rj523_snapshot(x.id) order by x.name,x.id),'[]'::jsonb) into result
 from (
  select d.id,d.name from public.departments d
  left join public.rj523_pilot p on p.department_id=d.id
  where d.verified and d.archived_at is null and (s='all' or coalesce(p.status,'setup')=s)
   and (after_name is null or (d.name,d.id)>(after_name,after_id))
  order by d.name,d.id limit 101
 ) x;
 n:=jsonb_array_length(result);
 if n>100 then result:=result-100; end if;
 return jsonb_build_object('items',result,'has_more',n>100,'counts',totals);
end $$;

-- Review is a tracking decision only and does not modify memberships/modules.
create or replace function public.rj523_review(d uuid, expected integer, action text, note text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare p public.rj523_pilot%rowtype; metrics jsonb; next_status text;
begin
 if not public.rj522_founder() then raise exception 'Founder access required' using errcode='42501'; end if;
 if expected is null or expected<0 or action is null or action not in ('start','pause','return')
 or note is null or char_length(btrim(note))>500
 or (action in ('pause','return') and char_length(btrim(note))<3)
 then raise exception 'Invalid review; enter a short reason when pausing or returning'; end if;
 metrics:=public.rj523_snapshot(d);
 insert into public.rj523_pilot(department_id) values(d) on conflict(department_id) do nothing;
 select * into p from public.rj523_pilot where department_id=d for update;
 if p.revision<>expected then raise exception 'Checklist changed. Refresh and try again'; end if;
 metrics:=public.rj523_snapshot(d);
 if action='start' then
  if p.status<>'ready' or not coalesce((metrics->>'ready_to_request')::boolean,false)
  then raise exception 'Current checklist and administrator readiness request required'; end if;
  next_status:='pilot';
 elsif action='pause' then
  if p.status not in ('pilot','ready') then raise exception 'Only a pilot or pending review can be paused'; end if;
  next_status:='paused';
 else
  if p.status not in ('ready','paused') then raise exception 'Only a pending or paused review can be returned'; end if;
  next_status:='setup';
 end if;
 update public.rj523_pilot set status=next_status,founder_note=btrim(note),
  started_at=case when action='start' then coalesce(p.started_at,now()) else p.started_at end,
  requested_at=case when next_status='setup' then null else p.requested_at end,
  revision=p.revision+1,updated_by=auth.uid(),updated_at=now()
 where department_id=d;
 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'beta pilot status changed',jsonb_build_object('status',next_status));
 return public.rj523_snapshot(d);
end $$;

revoke all on function public.rj523_valid_checks(jsonb),public.rj523_snapshot(uuid),public.rj523_get(uuid),
 public.rj523_save(uuid,integer,jsonb,boolean),public.rj523_founder_list(text,text,uuid),
 public.rj523_review(uuid,integer,text,text) from public,anon,authenticated;
grant execute on function public.rj523_get(uuid),public.rj523_save(uuid,integer,jsonb,boolean),
 public.rj523_founder_list(text,text,uuid),public.rj523_review(uuid,integer,text,text) to authenticated;

-- RC524 district directory: no private contacts, staffing/availability or incident data.
create or replace function public.rj524_directory(d uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare district text;
begin
 if auth.uid() is null or public.rj_network_officer(d,auth.uid()) is distinct from true then
  raise exception 'Officer Network permission required' using errcode='42501'; end if;
 select district_key::text into district from public.departments where id=d and verified and archived_at is null;
 if not found then raise exception 'Verified active department required'; end if;
 return jsonb_build_object('district',district,'departments',coalesce((
  select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'code',t.code,'state',t.state,
   'district_calendar',coalesce(public.rj_module(t.id,'district_calendar'),false),
   'communications',coalesce(public.rj_module(t.id,'communications'),false)) order by t.name,t.id)
  from public.departments t where t.verified and t.archived_at is null and t.id<>d
   and nullif(btrim(district),'') is not null and t.district_key::text=district
 ),'[]'::jsonb));
end $$;
revoke all on function public.rj524_directory(uuid) from public,anon,authenticated;
grant execute on function public.rj524_directory(uuid) to authenticated;

-- RC527: expose scheduler configuration status to department admins, not job
-- contents, other departments' data, secrets or device endpoints. The existing
-- RC512/512a jobs, deduplication and preferences are not modified.
create or replace function public.rj527_reminder_status(d uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare enabled boolean; tick_active boolean; push_active boolean;
begin
 if public.rj518_admin(d) is distinct from true then raise exception 'Department administrator required' using errcode='42501'; end if;
 select coalesce((select s.enabled from public.rj512_settings s where s.department_id=d),true) into enabled;
 select exists(select 1 from cron.job where jobname='readyjake-reminders-512' and active),
        exists(select 1 from cron.job where jobname='readyjake-reminder-push-512a' and active)
 into tick_active,push_active;
 return jsonb_build_object('enabled',enabled,'in_app_scheduler_active',tick_active,'push_scheduler_active',push_active);
end $$;
revoke all on function public.rj527_reminder_status(uuid) from public,anon,authenticated;
grant execute on function public.rj527_reminder_status(uuid) to authenticated;

-- RC525, RC526 and RC528 build on existing authorized sharing, quick-look
-- reports and branding RPCs. No changes to their policies or entitlements.
notify pgrst,'reload schema';
commit;
