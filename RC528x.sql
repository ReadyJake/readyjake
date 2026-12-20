-- ReadyJake RC528x: department-local Fire Service Report times, independent of run numbering.
begin;
set local lock_timeout='10s';
create table if not exists public.rj_report_timezones(
 department_id uuid primary key references public.departments(id) on delete cascade,
 timezone text not null,
 updated_by uuid not null,
 updated_at timestamptz not null default now()
);
alter table public.rj_report_timezones enable row level security;
revoke all on public.rj_report_timezones from public,anon,authenticated;
-- Report preference > existing numbering policy > valid device zone > UTC.
create or replace function public.rj528x_zone(d uuid,device_zone text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare z text; source text;
begin
 if public.rj528r_allowed(d,auth.uid()) is distinct from true then raise exception 'Not authorized' using errcode='42501';end if;
 select t.timezone into z from public.rj_report_timezones t where t.department_id=d;
 if z is not null then source:='report';
 else
  select t.timezone into z from public.rj_run_number_settings t where t.department_id=d;
  if z is not null then source:='numbering';
  elsif device_zone is not null and exists(select 1 from pg_catalog.pg_timezone_names n where n.name=device_zone) then z:=device_zone;source:='device';
  else z:='UTC';source:='fallback';end if;
 end if;
 return jsonb_build_object('timezone',z,'source',source);
end $$;
create or replace function public.rj528x_set_zone(d uuid,z text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if public.rj528r_allowed(d,auth.uid()) is distinct from true or public.rj518_admin(d) is distinct from true then raise exception 'Department administrator required' using errcode='42501';end if;
 if z is null or not exists(select 1 from pg_catalog.pg_timezone_names n where n.name=z) then raise exception 'Choose a valid IANA time zone';end if;
 insert into public.rj_report_timezones(department_id,timezone,updated_by) values(d,z,auth.uid()) on conflict(department_id) do update set timezone=excluded.timezone,updated_by=excluded.updated_by,updated_at=now();
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'report time zone updated',jsonb_build_object('timezone',z));
 return public.rj528x_zone(d,null);
end $$;
create or replace function public.rj528x_context(d uuid,c uuid,at_time timestamptz,mode text,device_zone text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 return public.rj528w_context(d,c,at_time,mode)||jsonb_build_object('timezone',public.rj528x_zone(d,device_zone)->>'timezone');
end $$;
create or replace function public.rj528x_save(d uuid,rid uuid,c uuid,at_time timestamptz,mode text,expected integer,p jsonb,approve boolean,reviewed_context jsonb,device_zone text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.rj_fire_service_reports%rowtype; incident public.rj_calls%rowtype;
 k text; cap integer; u uuid:=auth.uid(); ss jsonb; name text; ctx jsonb;
begin
 if public.rj528r_allowed(d,u) is distinct from true then raise exception 'Not authorized' using errcode='42501';end if;
 if rid is null then raise exception 'Missing report identifier';end if;
 if c is not null then
  perform 1 from public.rj_calls x where x.id=c and x.department_id=d for update;
  if not found then raise exception 'Incident unavailable';end if;
 end if;
 ctx:=public.rj528x_context(d,c,at_time,mode,device_zone)-'metrics';
 select * into r from public.rj_fire_service_reports x where x.id=rid and x.department_id=d for update;
 if r.id is not null and r.call_id is distinct from c then raise exception 'Association changed. Reopen the report.';end if;
 if r.id is not null and r.association='linked' and mode is distinct from 'linked' then raise exception 'Linked report cannot be detached here';end if;
 if c is not null and exists(select 1 from public.rj_fire_service_reports x where x.call_id=c and x.id<>rid) then raise exception 'This incident already has a customer report';end if;
 if coalesce(r.revision,0) is distinct from expected or (r.id is not null and r.status<>'draft') then raise exception 'Report changed or approved. Reopen to see current version.';end if;
 if approve is null or jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>160000
 or p - array['report_format','incident_type','incident_detail','location','weather','station','officer_in_charge','customer_name','customer_email','reply_to','summary','timeline','actions','personnel_resources','vehicles_resources','equipment_resources','other_agencies','casualties','damage_estimate','preliminary_cause','findings','evidence_summary','witness_summary','recommendations','higher_approval']::text[] <> '{}'::jsonb then raise exception 'Invalid expanded report fields';end if;
 foreach k in array array['report_format','incident_type','incident_detail','location','weather','station','officer_in_charge','customer_name','customer_email','reply_to','summary','timeline','actions','personnel_resources','vehicles_resources','equipment_resources','other_agencies','casualties','damage_estimate','preliminary_cause','findings','evidence_summary','witness_summary','recommendations','higher_approval'] loop
  cap:=case when k in ('summary','timeline','actions','findings','recommendations') then 6000 when k='witness_summary' then 4000 when k='evidence_summary' then 2000 when k in ('report_format','incident_type') then 80 when k in ('customer_name','customer_email','reply_to','incident_detail','station','officer_in_charge') then 254 else 600 end;
  if jsonb_typeof(p->k) is distinct from 'string' or char_length(p->>k)>cap then raise exception 'Invalid report text: %',k;end if;
 end loop;
 if p->>'report_format' is distinct from 'expanded_v1' then raise exception 'Unsupported report format';end if;
 if p->>'incident_type' not in ('','Fire','Medical emergency','Rescue','Hazardous material response','Alarm / investigation','Service call','Motor vehicle incident','Mutual aid','Other') then raise exception 'Invalid incident type';end if;
 if (p->>'customer_email')<>'' and (p->>'customer_email') !~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+\.[^[:space:]@,;<>]+$' then raise exception 'Enter one valid customer email';end if;
 if (p->>'reply_to')<>'' and (p->>'reply_to') !~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+\.[^[:space:]@,;<>]+$' then raise exception 'Enter one valid department reply email';end if;
 if approve then
  if exists(select 1 from unnest(array['incident_type','location','station','officer_in_charge','customer_name','summary','findings','actions','recommendations']) f(key) where length(btrim(p->>f.key))=0) then raise exception 'Complete incident type, location, station, officer, customer, narrative, findings, actions and recommendations';end if;
  
  if reviewed_context is distinct from ctx then raise exception 'Incident details changed since preview. Reopen the report and review again.';end if;
  select nullif(btrim(x.display_name),'') into name from public.profiles x where x.id=u;
  if name is null then raise exception 'Complete your member name first';end if;
  ss:=ctx||jsonb_build_object('format','expanded_v1','approved_by_name',name);
 end if;
 if r.id is null then
  insert into public.rj_fire_service_reports(id,department_id,call_id,association,service_at,payload,status,created_by,updated_by,approved_at,approved_by,snapshot)
  values(rid,d,c,mode,case when c is null then at_time end,p,case when approve then 'approved' else 'draft' end,u,u,case when approve then now() end,case when approve then u end,ss) returning * into r;
 else
  update public.rj_fire_service_reports x set payload=p,association=mode,service_at=case when c is null then at_time else x.service_at end,revision=x.revision+1,status=case when approve then 'approved' else 'draft' end,
   updated_by=u,updated_at=now(),approved_at=case when approve then now() end,approved_by=case when approve then u end,snapshot=ss
  where x.id=r.id returning * into r;
 end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,u,case when approve then 'fire service report approved' else 'fire service report draft saved' end,jsonb_build_object('report_id',r.id,'call_id',c,'revision',r.revision));
 return to_jsonb(r) - array['attempt_id','sender','created_by','updated_by','approved_by']::text[];
end $$;


revoke execute on function public.rj528w_save(uuid,uuid,uuid,timestamptz,text,integer,jsonb,boolean,jsonb) from public,anon,authenticated;
revoke all on function public.rj528x_zone(uuid,text),public.rj528x_set_zone(uuid,text),public.rj528x_context(uuid,uuid,timestamptz,text,text),public.rj528x_save(uuid,uuid,uuid,timestamptz,text,integer,jsonb,boolean,jsonb,text) from public,anon,authenticated;
grant execute on function public.rj528x_zone(uuid,text),public.rj528x_set_zone(uuid,text),public.rj528x_context(uuid,uuid,timestamptz,text,text),public.rj528x_save(uuid,uuid,uuid,timestamptz,text,integer,jsonb,boolean,jsonb,text) to authenticated;
notify pgrst,'reload schema';
commit;
