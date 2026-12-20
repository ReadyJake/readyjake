-- ReadyJake RC528v: expanded customer incident reports. Apply after RC528u.sql.
begin;
set local lock_timeout='10s';
-- Customer-release context: only incident identifiers, department timezone and response metric timestamps.
-- No internal dispatch narrative, witness contacts, patient information or evidence content is copied.
create or replace function public.rj528v_context(d uuid,c uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not public.rj528r_allowed(d,auth.uid()) or not public.rj528r_fire(d,c) then raise exception 'Fire report not authorized' using errcode='42501';end if;
 select jsonb_build_object('department',a.name,'incident_number',x.incident_number,'run_number',x.run_number,'incident_at',x.started_at,
  'timezone',coalesce(s.timezone,'UTC'),'metrics',coalesce((select jsonb_agg(jsonb_build_object('service',m.service,'dispatched_at',m.dispatched_at,'signon_at',m.signon_at,'apparatus_at',m.apparatus_at,'scene_at',m.scene_at,'clear_at',m.clear_at,'available_at',m.available_at) order by m.service) from public.rj_response_metrics m where m.call_id=x.id),'[]'::jsonb))
 into result from public.rj_calls x join public.departments a on a.id=x.department_id left join public.rj_run_number_settings s on s.department_id=x.department_id where x.id=c and x.department_id=d;
 if result is null then raise exception 'Incident unavailable';end if;
 return result;
end $$;
create or replace function public.rj528v_get(d uuid,c uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not public.rj528r_allowed(d,auth.uid()) or not public.rj528r_fire(d,c) then
 raise exception 'Fire service report unavailable or not authorized' using errcode='42501';end if;
 select to_jsonb(r) - array['attempt_id','sender','created_by','updated_by','approved_by']::text[] into result
 from public.rj_fire_service_reports r where r.department_id=d and r.call_id=c;
 return result;
end $$;
create or replace function public.rj528v_save(d uuid,c uuid,expected integer,p jsonb,approve boolean,reviewed_context jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.rj_fire_service_reports%rowtype; incident public.rj_calls%rowtype;
 k text; cap integer; u uuid:=auth.uid(); ss jsonb; name text; ctx jsonb;
begin
 if not public.rj528r_allowed(d,u) or not public.rj528r_fire(d,c) then raise exception 'Fire report not authorized' using errcode='42501';end if;
 select * into incident from public.rj_calls x where x.id=c and x.department_id=d for update;
 if not found or not public.rj528r_fire(d,c) then raise exception 'Incident unavailable';end if;
 select * into r from public.rj_fire_service_reports x where x.call_id=c and x.department_id=d for update;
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
  ctx:=public.rj528v_context(d,c)-'metrics';
  if reviewed_context is distinct from ctx then raise exception 'Incident details changed since preview. Reopen the report and review again.';end if;
  select nullif(btrim(x.display_name),'') into name from public.profiles x where x.id=u;
  if name is null then raise exception 'Complete your member name first';end if;
  ss:=ctx||jsonb_build_object('format','expanded_v1','approved_by_name',name);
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


-- Require the expanded client for reads and writes, preventing stale clients from exporting incomplete PDFs.
revoke execute on function public.rj528r_get(uuid,uuid),public.rj528r_save(uuid,uuid,integer,jsonb,boolean) from public,anon,authenticated;
revoke all on function public.rj528v_context(uuid,uuid),public.rj528v_get(uuid,uuid),public.rj528v_save(uuid,uuid,integer,jsonb,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.rj528v_context(uuid,uuid),public.rj528v_get(uuid,uuid),public.rj528v_save(uuid,uuid,integer,jsonb,boolean,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
