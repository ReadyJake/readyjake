-- RC499 clinical prototype. FICTIONAL DATA ONLY. Disabled for all departments by default.
-- Run RC498 first. Never expose rj_clinical through PostgREST or grant client table access.
begin;
create schema if not exists rj_clinical;
revoke all on schema rj_clinical from public, anon, authenticated, service_role;
create table if not exists rj_clinical.settings (
 department_id uuid primary key, test_enabled boolean not null default false
);
create table if not exists rj_clinical.leads (
 department_id uuid not null, user_id uuid not null,
 role text not null check(role in ('designated_officer','ems_director')),
 primary key(department_id,user_id), unique(department_id,role)
);
create table if not exists rj_clinical.scene_access (
 call_id uuid not null references public.rj_calls(id) on delete restrict,
 department_id uuid not null, user_id uuid not null, granted_by uuid not null,
 granted_at timestamptz not null default clock_timestamp(),
 primary key(call_id,user_id)
);
create table if not exists rj_clinical.reports (
 id uuid primary key, call_id uuid not null references public.rj_calls(id) on delete restrict,
 department_id uuid not null, author_id uuid not null,
 signed_at timestamptz not null default clock_timestamp(), body jsonb not null,
 check(jsonb_typeof(body)='object' and octet_length(body::text)<=64000)
);
create index if not exists rj_clinical_reports_call_idx on rj_clinical.reports(call_id);
create table if not exists rj_clinical.addenda (
 id uuid primary key, report_id uuid not null references rj_clinical.reports(id) on delete restrict,
 author_id uuid not null, signed_at timestamptz not null default clock_timestamp(),
 body text not null check(length(btrim(body)) between 1 and 16000)
);
create table if not exists rj_clinical.audit (
 id bigint generated always as identity primary key, department_id uuid not null,
 call_id uuid not null, report_id uuid, actor_id uuid not null, subject_id uuid,
 action text not null, occurred_at timestamptz not null default clock_timestamp()
);
alter table rj_clinical.settings enable row level security;
alter table rj_clinical.leads enable row level security;
alter table rj_clinical.scene_access enable row level security;
alter table rj_clinical.reports enable row level security;
alter table rj_clinical.addenda enable row level security;
alter table rj_clinical.audit enable row level security;
revoke all on all tables in schema rj_clinical from public, anon, authenticated, service_role;
revoke all on all sequences in schema rj_clinical from public, anon, authenticated, service_role;
create or replace function rj_clinical.immutable() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $$
begin raise exception 'Clinical records are append-only'; end; $$;
drop trigger if exists rj_pcr_immutable on rj_clinical.reports;
create trigger rj_pcr_immutable before update or delete or truncate on rj_clinical.reports for each statement execute function rj_clinical.immutable();
drop trigger if exists rj_pcr_immutable on rj_clinical.addenda;
create trigger rj_pcr_immutable before update or delete or truncate on rj_clinical.addenda for each statement execute function rj_clinical.immutable();
drop trigger if exists rj_pcr_immutable on rj_clinical.audit;
create trigger rj_pcr_immutable before update or delete or truncate on rj_clinical.audit for each statement execute function rj_clinical.immutable();
-- A linked incident may not be moved into another department.
create or replace function rj_clinical.guard_call() returns trigger language plpgsql
security definer set search_path=pg_catalog,pg_temp as $$
begin
 if new.department_id is distinct from old.department_id and
 (exists(select 1 from rj_clinical.reports r where r.call_id=old.id) or
 exists(select 1 from rj_clinical.scene_access s where s.call_id=old.id)) then
 raise exception 'Clinical incident department cannot be changed'; end if;
 return new;
end; $$;
drop trigger if exists rj_pcr_guard_call on public.rj_calls;
create trigger rj_pcr_guard_call before update of department_id on public.rj_calls for each row execute function rj_clinical.guard_call();
create or replace function rj_clinical.active_member(d uuid,u uuid) returns boolean
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select u is not null and exists(select 1 from public.memberships m where m.department_id=d and m.user_id=u and m.status='active');
$$;
create or replace function rj_clinical.is_lead(d uuid) returns boolean
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select rj_clinical.active_member(d,auth.uid()) and exists(select 1 from rj_clinical.leads l where l.department_id=d and l.user_id=auth.uid());
$$;
create or replace function rj_clinical.eligible_call(c uuid) returns uuid
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select x.department_id from public.rj_calls x join rj_clinical.settings s on s.department_id=x.department_id and s.test_enabled
 where x.id=c and (lower(coalesce(nullif(to_jsonb(x)->>'call_category',''),nullif(to_jsonb(x)->>'dispatch_category',''),case when x.incident_number ~* '^WORM([[:space:]]|$)' then 'ems' else 'unclassified' end)) in ('ems','both')
 or exists(select 1 from rj_clinical.reports r where r.call_id=x.id and r.department_id=x.department_id));
$$;
create or replace function rj_clinical.is_scene(c uuid,d uuid,u uuid) returns boolean
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select rj_clinical.active_member(d,u) and exists(select 1 from public.rj_call_attendance a where a.call_id=c and a.department_id=d and a.user_id=u and lower(a.assignment::text)='scene');
$$;
create or replace function rj_clinical.can_access(c uuid,d uuid) returns boolean
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select coalesce(d=rj_clinical.eligible_call(c),false) and (rj_clinical.is_lead(d) or
 (rj_clinical.is_scene(c,d,auth.uid()) and exists(select 1 from rj_clinical.scene_access s where s.call_id=c and s.department_id=d and s.user_id=auth.uid())));
$$;
create or replace function rj_clinical.require_access(c uuid) returns uuid
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare d uuid:=rj_clinical.eligible_call(c);
begin if not coalesce(rj_clinical.can_access(c,d),false) then raise exception 'Clinical access denied' using errcode='42501'; end if; return d; end; $$;
-- Never return clinical data through general incident queries.
create or replace function public.rj_pcr_available(d uuid, calls uuid[]) returns uuid[]
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select coalesce(array_agg(x.id),array[]::uuid[]) from public.rj_calls x where x.department_id=d and x.id=any(calls) and rj_clinical.can_access(x.id,d);
$$;
create or replace function public.rj_pcr_workspace(c uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare d uuid:=rj_clinical.require_access(c); result jsonb; lead boolean:=rj_clinical.is_lead(d);
begin
 insert into rj_clinical.audit(department_id,call_id,actor_id,action) values(d,c,auth.uid(),'read_workspace');
 select jsonb_build_object('lead',lead,'reports',coalesce((select jsonb_agg(to_jsonb(r)||jsonb_build_object('addenda',coalesce((select jsonb_agg(to_jsonb(a) order by a.signed_at,a.id) from rj_clinical.addenda a where a.report_id=r.id),'[]'::jsonb)) order by r.signed_at,r.id) from rj_clinical.reports r where r.call_id=c and r.department_id=d),'[]'::jsonb),
 'scene',case when lead then coalesce((select jsonb_agg(jsonb_build_object('user_id',a.user_id,'name',a.identity_at_record,'approved',exists(select 1 from rj_clinical.scene_access s where s.call_id=c and s.department_id=d and s.user_id=a.user_id))) from public.rj_call_attendance a where a.call_id=c and a.department_id=d and lower(a.assignment::text)='scene' and rj_clinical.active_member(d,a.user_id)),'[]'::jsonb) else '[]'::jsonb end) into result;
 return result;
end; $$;
create or replace function public.rj_pcr_scene_access(c uuid,u uuid,allow_access boolean) returns void
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare d uuid:=rj_clinical.require_access(c);
begin
 if not rj_clinical.is_lead(d) then raise exception 'Clinical lead required' using errcode='42501'; end if;
 if allow_access then
  if not rj_clinical.is_scene(c,d,u) then raise exception 'Verified scene attendance required'; end if;
  insert into rj_clinical.scene_access(call_id,department_id,user_id,granted_by) values(c,d,u,auth.uid()) on conflict do nothing;
 else delete from rj_clinical.scene_access s where s.call_id=c and s.department_id=d and s.user_id=u; end if;
 insert into rj_clinical.audit(department_id,call_id,actor_id,subject_id,action) values(d,c,auth.uid(),u,case when allow_access then 'grant_scene' else 'revoke_scene' end);
end; $$;
create or replace function public.rj_pcr_sign(c uuid,r uuid,p jsonb) returns uuid
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare d uuid:=rj_clinical.require_access(c); k text; v jsonb;
begin
 if r is null or p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>64000 then raise exception 'Invalid report'; end if;
 if exists(select 1 from public.rj_calls x where x.id=c and coalesce(x.cancelled,false)) then raise exception 'Cancelled incident'; end if;
 if exists(select 1 from jsonb_object_keys(p) as z(key) where key not in ('patient_name','dob','chief_complaint','history','medications','allergies','findings','treatment','disposition','vitals')) then raise exception 'Invalid report field'; end if;
 foreach k in array array['patient_name','dob','chief_complaint','history','medications','allergies','findings','treatment','disposition'] loop
  if jsonb_typeof(p->k) is distinct from 'string' or length(p->>k)>16000 then raise exception 'Invalid clinical text field'; end if;
 end loop;
 if length(btrim(p->>'patient_name'))=0 or length(btrim(p->>'chief_complaint'))=0 then raise exception 'Patient name (or Unknown) and chief complaint required'; end if;
 if p->>'dob'<>'' and ((p->>'dob')::date>current_date or (p->>'dob')::date<date '1800-01-01') then raise exception 'Invalid DOB'; end if;
 if jsonb_typeof(p->'vitals') is distinct from 'array' or jsonb_array_length(p->'vitals')>40 then raise exception 'Invalid vital sets'; end if;
 for v in select value from jsonb_array_elements(p->'vitals') loop
  if jsonb_typeof(v)<>'object' or exists(select 1 from jsonb_object_keys(v) as z(key) where key not in ('observed_at','bp','pulse','spo2','respirations','glucose','loc')) then raise exception 'Invalid vitals'; end if;
  foreach k in array array['observed_at','bp','pulse','spo2','respirations','glucose','loc'] loop
   if jsonb_typeof(v->k) is distinct from 'string' or length(v->>k)>200 then raise exception 'Invalid vital field'; end if;
  end loop;
  if coalesce(v->>'observed_at','')='' then raise exception 'Vital observation time required'; end if;
  perform (v->>'observed_at')::timestamptz;
 end loop;
 insert into rj_clinical.reports(id,call_id,department_id,author_id,body) values(r,c,d,auth.uid(),p) on conflict(id) do nothing;
 if not found then
  if not exists(select 1 from rj_clinical.reports x where x.id=r and x.call_id=c and x.department_id=d and x.author_id=auth.uid() and x.body=p) then raise exception 'Report identifier conflict'; end if;
  return r;
 end if;
 insert into rj_clinical.audit(department_id,call_id,report_id,actor_id,action) values(d,c,r,auth.uid(),'sign'); return r;
end; $$;
create or replace function public.rj_pcr_addendum(c uuid,r uuid,a uuid,n text) returns uuid
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare d uuid:=rj_clinical.require_access(c);
begin
 if not exists(select 1 from rj_clinical.reports x where x.id=r and x.call_id=c and x.department_id=d) then raise exception 'Report unavailable'; end if;
 if a is null or n is null or length(btrim(n)) not between 1 and 16000 then raise exception 'Invalid addendum'; end if;
 insert into rj_clinical.addenda(id,report_id,author_id,body) values(a,r,auth.uid(),n) on conflict(id) do nothing;
 if not found then
  if not exists(select 1 from rj_clinical.addenda x where x.id=a and x.report_id=r and x.author_id=auth.uid() and x.body=n) then raise exception 'Addendum identifier conflict'; end if;
  return a;
 end if;
 insert into rj_clinical.audit(department_id,call_id,report_id,actor_id,action) values(d,c,r,auth.uid(),'addendum'); return a;
end; $$;
revoke all on all functions in schema rj_clinical from public, anon, authenticated, service_role;
revoke all on function public.rj_pcr_available(uuid,uuid[]),public.rj_pcr_workspace(uuid),public.rj_pcr_scene_access(uuid,uuid,boolean),public.rj_pcr_sign(uuid,uuid,jsonb),public.rj_pcr_addendum(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.rj_pcr_available(uuid,uuid[]),public.rj_pcr_workspace(uuid),public.rj_pcr_scene_access(uuid,uuid,boolean),public.rj_pcr_sign(uuid,uuid,jsonb),public.rj_pcr_addendum(uuid,uuid,uuid,text) to authenticated;
commit;
-- Activation is intentionally separate. Use fictional data in a separate test project only.
-- No automatic founder, admin, attendance officer, district, or station access.
