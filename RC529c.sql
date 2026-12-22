-- ReadyJake RC529c: combined repair/install with optional apparatus self-authorization notes.
-- Includes RC529b apparatus qualifications and
-- specialized training; qualification date optional when historical date is unknown.
-- Safe to run over RC528x/RC528y/RC528z/RC529/RC529a with prerequisite core schema.
-- Creates missing objects, preserves existing records; does not add training hours.
begin;
set local lock_timeout='10s';
create table if not exists public.rj_apparatus_qualifications (
 department_id uuid not null references public.departments(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 apparatus_id uuid not null references public.rj_apparatus(id) on delete cascade,
 status text not null check(status in ('training','qualified','revoked')),
 scope text not null check(scope in ('drive','operate','both')),
 qualified_on date,
 recognized_on date,
 expires_on date,
 notes text not null default '' check(char_length(notes)<=2000),
 updated_by uuid not null,
 updated_at timestamptz not null default now(),
 primary key(department_id,user_id,apparatus_id),
 constraint rj_apparatus_qualifications_dates_check check(expires_on is null or qualified_on is null or expires_on>=qualified_on)
);
-- Remove the old required-date checks only; preserve all other checks.
do $$
declare c record;
begin
 for c in select conname from pg_catalog.pg_constraint
  where conrelid='public.rj_apparatus_qualifications'::regclass and contype='c'
  and pg_get_constraintdef(oid) like '%qualified_on IS NOT NULL%'
  and (pg_get_constraintdef(oid) like '%status%' or pg_get_constraintdef(oid) like '%expires_on%')
 loop
  execute format('alter table public.rj_apparatus_qualifications drop constraint %I',c.conname);
 end loop;
end $$;
alter table public.rj_apparatus_qualifications add column if not exists recognized_on date;
alter table public.rj_apparatus_qualifications drop constraint if exists rj_apparatus_qualifications_dates_check;
alter table public.rj_apparatus_qualifications add constraint rj_apparatus_qualifications_dates_check
 check(expires_on is null or qualified_on is null or expires_on>=qualified_on);
alter table public.rj_apparatus_qualifications drop constraint if exists rj_apparatus_qualifications_status_check;
-- Normalize any RC529a records without claiming a recognition date was the
-- original course completion date. Retain that date and original officer audit.
update public.rj_apparatus_qualifications
 set recognized_on=coalesce(recognized_on,qualified_on),qualified_on=null,status='qualified'
 where status='grandfathered';
alter table public.rj_apparatus_qualifications add constraint rj_apparatus_qualifications_status_check
 check(status in ('training','qualified','revoked'));
alter table public.rj_apparatus_qualifications enable row level security;
revoke all on public.rj_apparatus_qualifications from public,anon,authenticated;

create or replace function public.rj529a_self_review(d uuid)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare allowed boolean:=false;
begin
 if auth.uid() is null or to_regprocedure('public.rj514a_self_cert_review(uuid)') is null then return false;end if;
 execute 'select public.rj514a_self_cert_review($1)' into allowed using d;
 return coalesce(allowed,false);
end $$;
revoke all on function public.rj529a_self_review(uuid) from public,anon,authenticated;

-- Existing qualification permission is the authorization to sign off apparatus.
create or replace function public.rj528y_access(d uuid,u uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
  select 1 from public.departments a
  join public.memberships m on m.department_id=a.id and m.user_id=auth.uid() and m.status='active'
  join public.memberships target on target.department_id=a.id and target.user_id=u and target.status='active'
  where a.id=d and a.verified and a.archived_at is null
  and (u=auth.uid() or m.role='admin' or exists(select 1 from public.rj_officer_permissions p
       where p.department_id=d and p.user_id=auth.uid() and p.permission='qualifications'))
 ) and coalesce(public.rj_module(d,'personnel'),false) and coalesce(public.rj_module(d,'apparatus'),false);
$$;
create or replace function public.rj528y_manage(d uuid,u uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select public.rj528y_access(d,u) and exists(
 select 1 from public.memberships m where m.department_id=d and m.user_id=auth.uid() and m.status='active'
 and (m.role='admin' or exists(select 1 from public.rj_officer_permissions p
 where p.department_id=d and p.user_id=auth.uid() and p.permission='qualifications')))
 and (u<>auth.uid() or public.rj529a_self_review(d));
$$;

create or replace function public.rj528y_list(d uuid,u uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.rj528y_access(d,u) is distinct from true then raise exception 'Apparatus qualifications unavailable for this membership or department' using errcode='42501';end if;
 return jsonb_build_object('can_edit',public.rj528y_manage(d,u),'units',coalesce((
 select jsonb_agg(jsonb_build_object('id',a.id,'unit_number',a.unit_number,'name',a.name,'kind',a.kind,'service_status',a.status,
 'qualification',case when q.apparatus_id is null then null else jsonb_build_object(
 'status',q.status,'scope',q.scope,'qualified_on',q.qualified_on,'recognized_on',q.recognized_on,'expires_on',q.expires_on,'notes',q.notes,
 'updated_at',q.updated_at,'updated_by_name',coalesce(p.display_name,'Former officer')) end)
 order by a.unit_number,a.name)
 from public.rj_apparatus a
 left join public.rj_apparatus_qualifications q on q.department_id=d and q.user_id=u and q.apparatus_id=a.id
 left join public.profiles p on p.id=q.updated_by
 where a.department_id=d and (a.status is distinct from 'Retired' or q.apparatus_id is not null)
 ),'[]'::jsonb));
end $$;

create or replace function public.rj528y_save(d uuid,u uuid,a uuid,s text,k text,earned date,expires date,n text,expected timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare old public.rj_apparatus_qualifications%rowtype; unit_status text;
begin
 if public.rj528y_manage(d,u) is distinct from true then raise exception 'Authorized qualifications officer required; independent review required for own record' using errcode='42501';end if;
 -- Serialize edits to a unit and validate department ownership on the server.
 select x.status into unit_status from public.rj_apparatus x where x.id=a and x.department_id=d for update;
 if not found then raise exception 'Apparatus unavailable';end if;
 if unit_status='Retired' then raise exception 'Retired apparatus cannot be edited';end if;
 if s is null or s not in ('training','qualified','revoked') or k is null or k not in ('drive','operate','both') then raise exception 'Choose a valid status and scope';end if;
 if earned>current_date or (expires is not null and earned is not null and expires<earned) then raise exception 'Check qualification and expiration dates';end if;
 if char_length(coalesce(n,''))>2000 then raise exception 'Notes too long';end if;
 -- The existing beta self-review permission is checked by rj528y_manage.
 -- Qualification notes are optional; actor and self_review remain audited.
 select * into old from public.rj_apparatus_qualifications q where q.department_id=d and q.user_id=u and q.apparatus_id=a;
 if old.updated_at is distinct from expected then raise exception 'Record changed; reopen and review before saving';end if;
 insert into public.rj_apparatus_qualifications(department_id,user_id,apparatus_id,status,scope,qualified_on,expires_on,notes,updated_by)
 values(d,u,a,s,k,earned,expires,btrim(coalesce(n,'')),auth.uid())
 on conflict(department_id,user_id,apparatus_id) do update set status=excluded.status,scope=excluded.scope,
 qualified_on=excluded.qualified_on,expires_on=excluded.expires_on,notes=excluded.notes,updated_by=excluded.updated_by,updated_at=clock_timestamp();
 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'apparatus qualification updated',jsonb_build_object('member_id',u,'apparatus_id',a,'previous_status',old.status,'previous_scope',old.scope,'previous_qualified_on',old.qualified_on,'previous_expires_on',old.expires_on,'previous_notes',old.notes,'status',s,'scope',k,'qualified_on',earned,'expires_on',expires,'notes',coalesce(n,''),'self_review',u=auth.uid()));
end $$;
revoke all on function public.rj528y_access(uuid,uuid),public.rj528y_manage(uuid,uuid),public.rj528y_list(uuid,uuid),public.rj528y_save(uuid,uuid,uuid,text,text,date,date,text,timestamptz) from public,anon,authenticated;
grant execute on function public.rj528y_list(uuid,uuid),public.rj528y_save(uuid,uuid,uuid,text,text,date,date,text,timestamptz) to authenticated;

create table if not exists public.rj_operator_training (
 id uuid primary key,
 department_id uuid not null references public.departments(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 -- Preserve historical unit identity/label even if the unit is later removed.
 apparatus_id uuid,
 apparatus_label text not null default '',
 category text not null check(category in ('driving','pump','hydraulic','aerial','saws','portable_pump','rope_rescue','scba','other')),
 equipment_detail text not null default '' check(char_length(equipment_detail)<=200),
 training_on date not null,
 minutes integer not null check(minutes between 1 and 1440),
 instructor text not null default '' check(char_length(instructor)<=200),
 notes text not null default '' check(char_length(notes)<=2000),
 recorded_by uuid not null,
 recorded_at timestamptz not null default now(),
 voided_at timestamptz,
 voided_by uuid,
 void_reason text,
 check(category<>'driving' or apparatus_id is not null),
 check(category<>'other' or length(btrim(equipment_detail))>0)
);
create index if not exists rj_operator_training_member_idx on public.rj_operator_training(department_id,user_id,training_on desc);
alter table public.rj_operator_training enable row level security;
revoke all on public.rj_operator_training from public,anon,authenticated;

create or replace function public.rj528z_access(d uuid,u uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
 select 1 from public.departments a
 join public.memberships m on m.department_id=a.id and m.user_id=auth.uid() and m.status='active'
 join public.memberships t on t.department_id=a.id and t.user_id=u and t.status='active'
 where a.id=d and a.verified and a.archived_at is null
 and (u=auth.uid() or m.role='admin' or exists(select 1 from public.rj_officer_permissions p
 where p.department_id=d and p.user_id=auth.uid() and p.permission in ('training','qualifications')))
 ) and coalesce(public.rj_module(d,'personnel'),false) and coalesce(public.rj_module(d,'apparatus'),false);
$$;
create or replace function public.rj528z_manage(d uuid,u uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select public.rj528z_access(d,u) and exists(
 select 1 from public.memberships m where m.department_id=d and m.user_id=auth.uid() and m.status='active'
 and (m.role='admin' or exists(select 1 from public.rj_officer_permissions p
 where p.department_id=d and p.user_id=auth.uid() and p.permission in ('training','qualifications'))))
 and (u<>auth.uid() or public.rj529a_self_review(d));
$$;
create or replace function public.rj528z_list(d uuid,u uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.rj528z_access(d,u) is distinct from true then raise exception 'Operator training unavailable' using errcode='42501';end if;
 return jsonb_build_object('can_edit',public.rj528z_manage(d,u),
 'units',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'unit_number',a.unit_number,'name',a.name,'service_status',a.status) order by a.unit_number,a.name)
 from public.rj_apparatus a where a.department_id=d),'[]'::jsonb),
 'entries',coalesce((select jsonb_agg((to_jsonb(t)-array['department_id','user_id','recorded_by','voided_by']::text[])||
 jsonb_build_object('recorded_by_name',coalesce(p.display_name,'Former officer'),'voided_by_name',v.display_name)
 order by t.training_on desc,t.recorded_at desc,t.id)
 from public.rj_operator_training t left join public.profiles p on p.id=t.recorded_by left join public.profiles v on v.id=t.voided_by
 where t.department_id=d and t.user_id=u),'[]'::jsonb));
end $$;

create or replace function public.rj528z_add(d uuid,u uuid,rid uuid,a uuid,k text,detail text,day date,mins integer,trainer text,n text)
returns void language plpgsql security definer set search_path='' as $$
declare label text:=''; old public.rj_operator_training%rowtype;
begin
 if public.rj528z_manage(d,u) is distinct from true then raise exception 'Authorized officer required; independent review required for own record' using errcode='42501';end if;
 if rid is null or k is null or k not in ('driving','pump','hydraulic','aerial','saws','portable_pump','rope_rescue','scba','other')
 or day is null or day>current_date or day<'1900-01-01'::date or mins is null or mins not between 1 and 1440
 or char_length(coalesce(detail,''))>200 or char_length(coalesce(trainer,''))>200 or char_length(coalesce(n,''))>2000
 or (k='driving' and a is null) or (k='other' and length(btrim(coalesce(detail,'')))=0)
 then raise exception 'Invalid training category, unit, date, duration or details';end if;
 if u=auth.uid() and length(btrim(coalesce(n,'')))=0 then raise exception 'Beta self-review requires evidence notes';end if;
 if a is not null then
  select concat_ws(' · ',x.unit_number,x.name) into label from public.rj_apparatus x where x.id=a and x.department_id=d for share;
  if not found then raise exception 'Apparatus unavailable in this department';end if;
 end if;
 insert into public.rj_operator_training(id,department_id,user_id,apparatus_id,apparatus_label,category,equipment_detail,training_on,minutes,instructor,notes,recorded_by)
 values(rid,d,u,a,label,k,btrim(coalesce(detail,'')),day,mins,btrim(coalesce(trainer,'')),btrim(coalesce(n,'')),auth.uid())
 on conflict(id) do nothing;
 if not found then
  select * into old from public.rj_operator_training t where t.id=rid and t.department_id=d and t.user_id=u and t.recorded_by=auth.uid();
  if not found or old.voided_at is not null or old.apparatus_id is distinct from a or old.category is distinct from k or old.training_on is distinct from day or old.minutes is distinct from mins
  or old.equipment_detail is distinct from btrim(coalesce(detail,'')) or old.instructor is distinct from btrim(coalesce(trainer,'')) or old.notes is distinct from btrim(coalesce(n,'')) then
   raise exception 'Training record identifier already used; reload the profile';
  end if;
  return;
 end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'operator training recorded',
 jsonb_build_object('record_id',rid,'member_id',u,'apparatus_id',a,'category',k,'minutes',mins,'training_on',day,'self_review',u=auth.uid()));
end $$;
create or replace function public.rj528z_void(d uuid,u uuid,rid uuid,reason text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.rj528z_manage(d,u) is distinct from true then raise exception 'Authorized officer required' using errcode='42501';end if;
 if length(btrim(coalesce(reason,''))) not between 1 and 1000 then raise exception 'A correction reason is required';end if;
 update public.rj_operator_training t set voided_at=clock_timestamp(),voided_by=auth.uid(),void_reason=btrim(reason)
 where t.id=rid and t.department_id=d and t.user_id=u and t.voided_at is null;
 if not found then raise exception 'Training record unavailable or already voided';end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'operator training voided',
 jsonb_build_object('record_id',rid,'member_id',u,'reason',btrim(reason)));
end $$;
revoke all on function public.rj528z_access(uuid,uuid),public.rj528z_manage(uuid,uuid),public.rj528z_list(uuid,uuid),public.rj528z_add(uuid,uuid,uuid,uuid,text,text,date,integer,text,text),public.rj528z_void(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.rj528z_list(uuid,uuid),public.rj528z_add(uuid,uuid,uuid,uuid,text,text,date,integer,text,text),public.rj528z_void(uuid,uuid,uuid,text) to authenticated;

notify pgrst,'reload schema';
commit;
-- Verify all three results are true.
select to_regprocedure('public.rj528y_list(uuid,uuid)') is not null as apparatus_qualifications_ready,
       to_regprocedure('public.rj528z_list(uuid,uuid)') is not null as operator_training_ready,
       exists(select 1 from pg_catalog.pg_constraint c
              where c.conrelid='public.rj_apparatus_qualifications'::regclass
              and c.conname='rj_apparatus_qualifications_status_check'
              and pg_get_constraintdef(c.oid) not like '%grandfathered%') as qualification_status_ready;
