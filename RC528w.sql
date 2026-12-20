-- ReadyJake RC528w: independent service reports. Apply after RC528v.
begin;
set local lock_timeout='10s';
alter table public.rj_fire_service_reports alter column call_id drop not null;
alter table public.rj_fire_service_reports add column if not exists association text not null default 'linked';
alter table public.rj_fire_service_reports add column if not exists service_at timestamptz;
alter table public.rj_fire_service_reports drop constraint if exists rj528w_association_check;
alter table public.rj_fire_service_reports add constraint rj528w_association_check check (
 (association='linked' and call_id is not null) or
 (association in ('pending','standalone') and call_id is null and service_at is not null));
create index if not exists rj528w_department_reports on public.rj_fire_service_reports(department_id,updated_at desc);
-- Keep one report per existing incident (legacy uniqueness); independent reports have NULL call IDs.
create or replace function public.rj528w_context(d uuid,c uuid,at_time timestamptz,mode text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if public.rj528r_allowed(d,auth.uid()) is distinct from true then raise exception 'Not authorized' using errcode='42501';end if;
 if mode='linked' and c is not null then
  result:=public.rj528v_context(d,c);
 elsif mode in ('standalone','pending') and c is null and at_time is not null and isfinite(at_time) then
  select jsonb_build_object('department',a.name,'incident_number',null,'run_number',null,'incident_at',at_time,
   'timezone',coalesce(s.timezone,'UTC'),'metrics','[]'::jsonb) into result
   from public.departments a left join public.rj_run_number_settings s on s.department_id=a.id where a.id=d;
 else raise exception 'Choose a valid association and service date/time';end if;
 return result||jsonb_build_object('association',mode);
end $$;
create or replace function public.rj528w_get(d uuid,rid uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if public.rj528r_allowed(d,auth.uid()) is distinct from true then raise exception 'Not authorized' using errcode='42501';end if;
 select to_jsonb(r)-array['attempt_id','sender','created_by','updated_by','approved_by']::text[] into result from public.rj_fire_service_reports r where r.department_id=d and r.id=rid;
 return result;
end $$;
create or replace function public.rj528w_list(d uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if public.rj528r_allowed(d,auth.uid()) is distinct from true then raise exception 'Not authorized' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'call_id',r.call_id,'association',r.association,'status',r.status,
 'service_at',coalesce(r.service_at,c.started_at,r.created_at),'location',r.payload->>'location','kind',r.payload->>'incident_type',
 'incident_number',c.incident_number,'run_number',c.run_number) order by coalesce(r.service_at,c.started_at,r.created_at) desc,r.id),'[]'::jsonb)
 into result from public.rj_fire_service_reports r left join public.rj_calls c on c.id=r.call_id and c.department_id=d where r.department_id=d;
 return result;
end $$;
create or replace function public.rj528w_save(d uuid,rid uuid,c uuid,at_time timestamptz,mode text,expected integer,p jsonb,approve boolean,reviewed_context jsonb)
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
 ctx:=public.rj528w_context(d,c,at_time,mode)-'metrics';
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


-- Link later without changing the immutable approved PDF snapshot.
create or replace function public.rj528w_link(d uuid,rid uuid,c uuid,expected integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.rj_fire_service_reports%rowtype;
begin
 if public.rj528r_allowed(d,auth.uid()) is distinct from true or public.rj528r_fire(d,c) is distinct from true then raise exception 'Not authorized or incident unavailable' using errcode='42501';end if;
 perform 1 from public.rj_calls x where x.id=c and x.department_id=d for update;
 if not found or public.rj528r_fire(d,c) is distinct from true then raise exception 'Incident unavailable';end if;
 select * into r from public.rj_fire_service_reports x where x.id=rid and x.department_id=d for update;
 if not found or r.call_id is not null or r.revision is distinct from expected or r.status not in ('draft','approved') then raise exception 'Report changed. Reopen it.';end if;
 if exists(select 1 from public.rj_fire_service_reports x where x.call_id=c) then raise exception 'This incident already has a customer report';end if;
 update public.rj_fire_service_reports x set call_id=c,association='linked',updated_at=now(),updated_by=auth.uid(),
 revision=case when x.status='draft' then x.revision+1 else x.revision end where x.id=rid returning * into r;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'fire service report linked',jsonb_build_object('report_id',rid,'call_id',c,'revision',r.revision));
 return to_jsonb(r)-array['attempt_id','sender','created_by','updated_by','approved_by']::text[];
end $$;
create or replace function public.rj528w_unapprove(d uuid,rid uuid,expected integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.rj_fire_service_reports%rowtype;
begin
 if public.rj528r_allowed(d,auth.uid()) is distinct from true then raise exception 'Not authorized' using errcode='42501';end if;
 update public.rj_fire_service_reports x set status='draft',snapshot=null,approved_at=null,approved_by=null,
 revision=x.revision+1,updated_by=auth.uid(),updated_at=now()
 where x.department_id=d and x.id=rid and x.revision=expected and x.status='approved' and x.first_attempt_at is null returning * into r;
 if not found then raise exception 'Report changed or a send has started';end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'fire service approval withdrawn',jsonb_build_object('report_id',rid,'revision',r.revision));
 return true;
end $$;
revoke execute on function public.rj528v_get(uuid,uuid),public.rj528v_save(uuid,uuid,integer,jsonb,boolean,jsonb),public.rj528r_unapprove(uuid,uuid,integer) from public,anon,authenticated;
revoke all on function public.rj528w_context(uuid,uuid,timestamptz,text),public.rj528w_get(uuid,uuid),public.rj528w_list(uuid),public.rj528w_save(uuid,uuid,uuid,timestamptz,text,integer,jsonb,boolean,jsonb),public.rj528w_link(uuid,uuid,uuid,integer),public.rj528w_unapprove(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.rj528w_context(uuid,uuid,timestamptz,text),public.rj528w_get(uuid,uuid),public.rj528w_list(uuid),public.rj528w_save(uuid,uuid,uuid,timestamptz,text,integer,jsonb,boolean,jsonb),public.rj528w_link(uuid,uuid,uuid,integer),public.rj528w_unapprove(uuid,uuid,integer) to authenticated;
notify pgrst,'reload schema';
commit;
