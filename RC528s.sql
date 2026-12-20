-- ReadyJake RC528s: customer incident reports, downloadable PDF only. Apply after RC528c; safe after RC528r.
begin;
set local lock_timeout='10s';
create table if not exists public.rj_fire_service_reports (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null references public.departments(id),
 call_id uuid not null unique references public.rj_calls(id) on delete restrict,
 payload jsonb not null,
 revision integer not null default 1,
 status text not null default 'draft' check(status in ('draft','approved','sending','accepted','retry')),
 created_by uuid not null,
 updated_by uuid not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 approved_at timestamptz,
 approved_by uuid,
 snapshot jsonb,
 first_attempt_at timestamptz,
 attempt_at timestamptz,
 attempt_id uuid,
 attempts integer not null default 0,
 sender text,
 provider_id text,
 accepted_at timestamptz,
 last_result text
);
alter table public.rj_fire_service_reports enable row level security;
revoke all on public.rj_fire_service_reports from public,anon,authenticated;
-- All access is via explicitly authorized RPCs. No anonymous data or direct table writes.
create or replace function public.rj528r_allowed(d uuid,u uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select u is not null and exists(select 1 from public.departments a
 join public.memberships m on m.department_id=a.id and m.user_id=u and m.status='active'
 where a.id=d and a.verified and a.archived_at is null
 and (m.role='admin' or exists(select 1 from public.rj_officer_permissions p
 where p.department_id=d and p.user_id=u and p.permission='attendance')))
 and coalesce(public.rj_module(d,'calls'),false);
$$;
create or replace function public.rj528r_fire(d uuid,c uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rj_calls x where x.id=c and x.department_id=d and not x.cancelled
 and lower(coalesce(nullif(to_jsonb(x)->>'call_category',''),nullif(to_jsonb(x)->>'dispatch_category',''),
 case when x.incident_number ~* '^WORF([[:space:]]|$)' then 'fire' else 'unclassified' end)) in ('fire','both'));
$$;
create or replace function public.rj528r_get(d uuid,c uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not public.rj528r_allowed(d,auth.uid()) or not public.rj528r_fire(d,c) then
 raise exception 'Fire service report unavailable or not authorized' using errcode='42501';end if;
 select to_jsonb(r) - array['attempt_id','sender','created_by','updated_by','approved_by']::text[] into result
 from public.rj_fire_service_reports r where r.department_id=d and r.call_id=c;
 return result;
end $$;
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
   'incident_number',incident.incident_number,'incident_at',incident.started_at,'approved_by_name',name);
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
-- Approved but never attempted reports can be unlocked for corrections.
create or replace function public.rj528r_unapprove(d uuid,c uuid,expected integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.rj_fire_service_reports%rowtype;
begin
 if not public.rj528r_allowed(d,auth.uid()) or not public.rj528r_fire(d,c) then raise exception 'Not authorized' using errcode='42501';end if;
 update public.rj_fire_service_reports x set status='draft',snapshot=null,approved_at=null,approved_by=null,
 revision=x.revision+1,updated_by=auth.uid(),updated_at=now()
 where x.department_id=d and x.call_id=c and x.revision=expected and x.status='approved' and x.first_attempt_at is null returning * into r;
 if not found then raise exception 'Report changed or a send has started';end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'fire service approval withdrawn',jsonb_build_object('report_id',r.id,'revision',r.revision));
 return true;
end $$;
-- Privileged edge-only claim; actor comes from the verified user JWT, never browser payload.
create or replace function public.rj528r_claim(d uuid,c uuid,u uuid,from_address text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.rj_fire_service_reports%rowtype;
begin
 if not public.rj528r_allowed(d,u) or not public.rj528r_fire(d,c) then raise exception 'Not authorized' using errcode='42501';end if;
 -- Serialize quota checks and claims for a department; never trust browser-supplied report fields.
 perform pg_advisory_xact_lock(hashtextextended(d::text,528));
 select * into r from public.rj_fire_service_reports x where x.call_id=c and x.department_id=d for update;
 if not found or r.status='draft' or r.approved_at is null or r.snapshot is null then raise exception 'Approve the report first';end if;
 if r.status='accepted' then return jsonb_build_object('already_accepted',true,'provider_id',r.provider_id);end if;
 if r.status='sending' and r.attempt_at>now()-interval '2 minutes' then raise exception 'A send attempt is in progress. Reopen shortly.';end if;
 if r.first_attempt_at is not null and r.first_attempt_at<now()-interval '23 hours' then raise exception 'Retry window expired; contact support to verify delivery before resending';end if;
 if r.attempts>=5 then raise exception 'Retry limit reached; contact support';end if;
 if r.first_attempt_at is null and (select count(*) from public.rj_fire_service_reports x where x.department_id=d and x.first_attempt_at>=now()-interval '24 hours')>=25 then raise exception 'Department daily report send limit reached';end if;
 update public.rj_fire_service_reports x set status='sending',first_attempt_at=coalesce(x.first_attempt_at,now()),attempt_at=now(),attempt_id=gen_random_uuid(),
 attempts=x.attempts+1,sender=coalesce(x.sender,from_address),last_result=null where x.id=r.id returning * into r;
 insert into public.audit_log(department_id,actor,action,detail) values(d,u,'fire service report send requested',jsonb_build_object('report_id',r.id,'attempt',r.attempts));
 return to_jsonb(r);
end $$;
create or replace function public.rj528r_finish(rid uuid,attempt uuid,outcome text,mail_id text)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.rj_fire_service_reports%rowtype;
begin
 if outcome not in ('accepted','retry') or (outcome='accepted' and (mail_id is null or length(mail_id)>200)) then raise exception 'Invalid result';end if;
 update public.rj_fire_service_reports x set status=outcome,provider_id=case when outcome='accepted' then mail_id end,
 accepted_at=case when outcome='accepted' then now() end,last_result=case when outcome='accepted' then 'Accepted by email provider; delivery not confirmed' else 'Provider acceptance not confirmed. Retry within the allowed window.' end
 where x.id=rid and x.attempt_id=attempt and x.status='sending' returning * into r;
 return found;
end $$;
revoke all on function public.rj528r_allowed(uuid,uuid),public.rj528r_fire(uuid,uuid),public.rj528r_unapprove(uuid,uuid,integer),public.rj528r_get(uuid,uuid),public.rj528r_save(uuid,uuid,integer,jsonb,boolean),public.rj528r_claim(uuid,uuid,uuid,text),public.rj528r_finish(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.rj528r_unapprove(uuid,uuid,integer),public.rj528r_get(uuid,uuid),public.rj528r_save(uuid,uuid,integer,jsonb,boolean) to authenticated;
-- Disable direct email delivery in this PDF-only release, including previously deployed endpoints.
revoke execute on function public.rj528r_claim(uuid,uuid,uuid,text),public.rj528r_finish(uuid,uuid,text,text) from service_role;
notify pgrst,'reload schema';
commit;
