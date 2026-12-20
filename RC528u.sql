-- ReadyJake RC528u: department-specific automatic run numbering.
-- Apply after RC528s and existing response metrics migrations (RC483 and later).
begin;
set local lock_timeout='10s';

create table if not exists public.rj_run_number_settings (
 department_id uuid primary key references public.departments(id) on delete cascade,
 start_date date not null,
 timezone text not null,
 reset_mode text not null check(reset_mode in ('calendar_year','continuous')),
 format text not null check(format in ('YYYY-NNNN','YY-NNNN','NNNN')),
 prefix text not null default '' check(prefix ~ '^[A-Za-z0-9-]{0,12}$'),
 first_number bigint not null check(first_number between 1 and 999999999),
 eligibility text not null check(eligibility in ('confirmed_response','all_non_cancelled')),
 configured_by uuid not null,
 configured_at timestamptz not null default now()
);
create table if not exists public.rj_run_number_counters (
 department_id uuid not null references public.departments(id) on delete cascade,
 period integer not null,
 last_number bigint not null check(last_number>0),
 primary key(department_id,period)
);
-- No call FK: retain a reservation even if an incident is later deleted as a duplicate.
create table if not exists public.rj_run_number_ledger (
 call_id uuid primary key,
 department_id uuid not null references public.departments(id) on delete restrict,
 period integer not null,
 sequence_number bigint not null check(sequence_number>0),
 local_year integer not null,
 run_number text not null,
 active boolean not null default true,
 assigned_at timestamptz not null default now(),
 changed_at timestamptz not null default now(),
 source text not null,
 unique(department_id,period,sequence_number)
);
alter table public.rj_run_number_settings enable row level security;
alter table public.rj_run_number_counters enable row level security;
alter table public.rj_run_number_ledger enable row level security;
revoke all on public.rj_run_number_settings,public.rj_run_number_counters,public.rj_run_number_ledger from public,anon,authenticated;

create or replace function public.rj528u_policy(d uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not public.rj528r_allowed(d,auth.uid()) then raise exception 'Incident officer access required' using errcode='42501';end if;
 select (to_jsonb(x)-array['configured_by']::text[])||jsonb_build_object('locked',exists(select 1 from public.rj_run_number_ledger l where l.department_id=d)) into result from public.rj_run_number_settings x where x.department_id=d;
 return result;
end $$;

create or replace function public.rj528u_settings(d uuid,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s date; tz text; mode text; fmt text; pre text; first_num bigint; elig text;
begin
 if public.rj518_admin(d) is distinct from true or public.rj528r_allowed(d,auth.uid()) is distinct from true then raise exception 'Department administrator required' using errcode='42501';end if;
 if p is null then return public.rj528u_policy(d);end if;
 if jsonb_typeof(p) is distinct from 'object' or p-array['start_date','timezone','reset_mode','format','prefix','first_number','eligibility']::text[] <> '{}'::jsonb then raise exception 'Invalid settings';end if;
 s:=(p->>'start_date')::date;tz:=p->>'timezone';mode:=p->>'reset_mode';fmt:=p->>'format';pre:=coalesce(p->>'prefix','');first_num:=(p->>'first_number')::bigint;elig:=p->>'eligibility';
 if tz is null or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then raise exception 'Choose a valid IANA time zone';end if;
 if s is null or s<(now() at time zone tz)::date or s>date '2200-01-01' then raise exception 'Choose today or a future activation date';end if;
 if mode is null or mode not in ('calendar_year','continuous') or fmt is null or fmt not in ('YYYY-NNNN','YY-NNNN','NNNN') or pre !~ '^[A-Za-z0-9-]{0,12}$' or first_num is null or first_num not between 1 and 999999999 or elig is null or elig not in ('confirmed_response','all_non_cancelled') then raise exception 'Invalid numbering options';end if;
 -- Serialize policy saves and allocations. Do not renumber after issuance.
 perform pg_advisory_xact_lock(hashtextextended(d::text,52821));
 if exists(select 1 from public.rj_run_number_ledger l where l.department_id=d) then raise exception 'Numbering has begun. Settings are locked to preserve issued run numbers.';end if;
 -- Never silently overwrite existing historical or manually assigned numbers.
 if exists(select 1 from public.rj_calls c where c.department_id=d and c.started_at>=(s::timestamp at time zone tz)) then raise exception 'Existing incidents overlap this activation date. Choose a future date after those incidents or contact support.';end if;
 insert into public.rj_run_number_settings(department_id,start_date,timezone,reset_mode,format,prefix,first_number,eligibility,configured_by)
 values(d,s,tz,mode,fmt,pre,first_num,elig,auth.uid())
 on conflict(department_id) do update set start_date=excluded.start_date,timezone=excluded.timezone,reset_mode=excluded.reset_mode,format=excluded.format,prefix=excluded.prefix,first_number=excluded.first_number,eligibility=excluded.eligibility,configured_by=excluded.configured_by,configured_at=now();
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'department run numbering configured',p);
 return public.rj528u_policy(d);
end $$;

-- Authoritative run number guard. Existing legacy run numbers outside the configured
-- activation window are unchanged. Number allocation is transactional, not browser-side.
create or replace function public.rj528u_call_number()
returns trigger language plpgsql security definer set search_path='' as $$
declare cfg public.rj_run_number_settings%rowtype; entry public.rj_run_number_ledger%rowtype; incident_day date; y integer; per integer; n bigint; number_text text; qualifies boolean; src text;
begin
 if tg_op='DELETE' then
  update public.rj_run_number_ledger set active=false,changed_at=now() where call_id=old.id and active;
  return old;
 end if;
 select * into entry from public.rj_run_number_ledger l where l.call_id=new.id;
 if entry.call_id is not null and entry.department_id<>new.department_id then raise exception 'Cannot move a numbered incident to a different department';end if;
 perform pg_advisory_xact_lock(hashtextextended(new.department_id::text,52821));
 select * into cfg from public.rj_run_number_settings x where x.department_id=new.department_id;
 if not found then return new;end if;
 incident_day:=(new.started_at at time zone cfg.timezone)::date;
 y:=extract(year from incident_day)::integer;
 if entry.call_id is not null and (incident_day<cfg.start_date or y<>entry.local_year) then raise exception 'Cannot change the numbering year of an issued incident';end if;
 if incident_day<cfg.start_date then return new;end if;
 -- Only actual incidents at or before server time qualify.
 select case when exists(select 1 from public.rj_response_metrics r where r.call_id=new.id and r.response_status='responded' and r.source='officer') then 'officer'
 when exists(select 1 from public.rj_response_metrics r where r.call_id=new.id and r.response_status='responded' and r.source='dispatch') then 'dispatch' end into src;
 qualifies:=not coalesce(new.cancelled,false) and new.started_at<=now() and (cfg.eligibility='all_non_cancelled' or src is not null);
 if entry.call_id is not null then
  -- Corrections void the reservation; never recycle the number. If a response is
  -- subsequently reconfirmed for this same incident, restore its original number.
  if entry.active is distinct from qualifies then
   update public.rj_run_number_ledger set active=qualifies,changed_at=now() where call_id=new.id;
  end if;
  new.run_number:=case when qualifies then entry.run_number else null end;
  return new;
 end if;
 if not qualifies then new.run_number:=null;return new;end if;
 per:=case when cfg.reset_mode='calendar_year' then y else 0 end;
 insert into public.rj_run_number_counters(department_id,period,last_number)
 values(new.department_id,per,cfg.first_number)
 on conflict(department_id,period) do update set last_number=public.rj_run_number_counters.last_number+1
 returning last_number into n;
 number_text:=cfg.prefix||case cfg.format when 'YYYY-NNNN' then y::text||'-' when 'YY-NNNN' then right(y::text,2)||'-' else '' end||lpad(n::text,greatest(4,length(n::text)),'0');
 insert into public.rj_run_number_ledger(call_id,department_id,period,sequence_number,local_year,run_number,source)
 values(new.id,new.department_id,per,n,y,number_text,coalesce(src,'dispatch_record'));
 new.run_number:=number_text;
 return new;
end $$;
drop trigger if exists rj528u_number_guard on public.rj_calls;
create trigger rj528u_number_guard before insert or update of run_number,cancelled,started_at,department_id or delete on public.rj_calls
for each row execute function public.rj528u_call_number();

-- Existing response derivation and officer corrections write the response-metrics table.
-- Reevaluate the incident after each response change; no number consumed for standby,
-- undetermined, no response or cancelled status under confirmed-response policy.
create or replace function public.rj528u_response_number()
returns trigger language plpgsql security definer set search_path='' as $$
declare cid uuid;
begin
 if tg_op='DELETE' then cid:=old.call_id;else cid:=new.call_id;end if;
 -- Avoid pointless writes or locks for departments not using automatic numbering.
 if exists(select 1 from public.rj_calls c join public.rj_run_number_settings s on s.department_id=c.department_id where c.id=cid and (c.started_at at time zone s.timezone)::date>=s.start_date) then
  update public.rj_calls c set run_number=c.run_number where c.id=cid;
 end if;
 if tg_op='DELETE' then return old;end if;
 return new;
end $$;
drop trigger if exists rj528u_response_capture on public.rj_response_metrics;
create trigger rj528u_response_capture after insert or update of response_status,source or delete on public.rj_response_metrics
for each row execute function public.rj528u_response_number();

-- Admin register includes void reservations, even when the linked duplicate call was deleted.
create or replace function public.rj528u_register(d uuid,y integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if public.rj518_admin(d) is distinct from true or public.rj528r_allowed(d,auth.uid()) is distinct from true or y is null or y not between 1900 and 2200 then raise exception 'Department administrator and valid year required' using errcode='42501';end if;
 select jsonb_build_object('count',count(*),'voided',count(*) filter(where not active)) into result from public.rj_run_number_ledger where department_id=d and local_year=y;
 return result||jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(x) order by x.sequence_number desc) from (
  select l.run_number,l.sequence_number,l.active,l.assigned_at,l.source,c.incident_number from public.rj_run_number_ledger l
  left join public.rj_calls c on c.id=l.call_id and c.department_id=l.department_id
  where l.department_id=d and l.local_year=y order by l.sequence_number desc limit 200
 ) x),'[]'::jsonb));
end $$;
revoke all on function public.rj528u_register(uuid,integer) from public,anon,authenticated;
grant execute on function public.rj528u_register(uuid,integer) to authenticated;
revoke all on function public.rj528u_policy(uuid),public.rj528u_settings(uuid,jsonb),public.rj528u_call_number(),public.rj528u_response_number() from public,anon,authenticated;
grant execute on function public.rj528u_policy(uuid),public.rj528u_settings(uuid,jsonb) to authenticated;

-- Capture both dispatch ID and the department run number at report approval.
create or replace function public.rj528r_save(d uuid,c uuid,expected integer,p jsonb,approve boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.rj_fire_service_reports%rowtype; incident public.rj_calls%rowtype;
 k text; cap integer; u uuid:=auth.uid(); ss jsonb; name text;
begin
 if not public.rj528r_allowed(d,u) or not public.rj528r_fire(d,c) then raise exception 'Fire report not authorized' using errcode='42501';end if;
 select * into incident from public.rj_calls x where x.id=c and x.department_id=d for update;
 if not found or not public.rj528r_fire(d,c) then raise exception 'Incident unavailable';end if;
 select * into r from public.rj_fire_service_reports x where x.call_id=c and x.department_id=d for update;
 if coalesce(r.revision,0) is distinct from expected or (r.id is not null and r.status<>'draft') then raise exception 'Report changed or approved. Reopen to see current version.';end if;
 if approve is null or jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>40000
 or p - array['customer_name','customer_email','reply_to','location','summary','findings','actions','recommendations']::text[] <> '{}'::jsonb then raise exception 'Invalid report fields';end if;
 foreach k in array array['customer_name','customer_email','reply_to','location','summary','findings','actions','recommendations'] loop
  cap:=case when k in ('summary','findings','actions','recommendations') then 4000 when k='location' then 300 else 254 end;
  if jsonb_typeof(p->k) is distinct from 'string' or char_length(p->>k)>cap then raise exception 'Invalid report text';end if;
 end loop;
 if (p->>'customer_email')<>'' and (p->>'customer_email') !~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+\.[^[:space:]@,;<>]+$' then raise exception 'Enter one valid customer email';end if;
 if (p->>'reply_to')<>'' and (p->>'reply_to') !~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+\.[^[:space:]@,;<>]+$' then raise exception 'Enter one valid department reply email';end if;
 if approve then
  if length(btrim(p->>'customer_name'))=0 or length(btrim(p->>'summary'))=0 or length(btrim(p->>'findings'))=0 or length(btrim(p->>'actions'))=0 or length(btrim(p->>'recommendations'))=0 then raise exception 'Customer name, summary, findings, actions and recommendations required for approval';end if;
  select nullif(btrim(x.display_name),'') into name from public.profiles x where x.id=u;
  if name is null then raise exception 'Complete your member name first';end if;
  ss:=jsonb_build_object('department',(select a.name from public.departments a where a.id=d),
   'incident_number',incident.incident_number,'run_number',incident.run_number,'incident_at',incident.started_at,'approved_by_name',name);
 end if;
 if r.id is null then
  insert into public.rj_fire_service_reports(department_id,call_id,payload,status,created_by,updated_by,approved_at,approved_by,snapshot)
  values(d,c,p,case when approve then 'approved' else 'draft' end,u,u,case when approve then now() end,case when approve then u end,ss) returning * into r;
 else
  update public.rj_fire_service_reports x set payload=p,revision=x.revision+1,status=case when approve then 'approved' else 'draft' end,
   updated_by=u,updated_at=now(),approved_at=case when approve then now() end,approved_by=case when approve then u end,snapshot=ss
  where x.id=r.id returning * into r;
 end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,u,case when approve then 'fire service report approved' else 'fire service report draft saved' end,jsonb_build_object('report_id',r.id,'call_id',c,'revision',r.revision));
 return to_jsonb(r) - array['attempt_id','sender','created_by','updated_by','approved_by']::text[];
end $$;

notify pgrst,'reload schema';
commit;
