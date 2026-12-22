-- ReadyJake RC530 — training evolution allocations (requires RC529c).
-- No writes to training attendance, training requirements, or operator hours.
begin;
set local lock_timeout='10s';
create table if not exists public.rj_training_evolution_allocations(
 kind text not null check(kind in ('event','manual')),
 source_id uuid not null,
 user_id uuid not null references public.profiles(id) on delete cascade,
 department_id uuid not null references public.departments(id) on delete cascade,
 evolutions jsonb not null default '[]'::jsonb check(jsonb_typeof(evolutions)='array'),
 revision integer not null default 1 check(revision>0),
 updated_by uuid not null,
 updated_at timestamptz not null default now(),
 primary key(kind,source_id,user_id)
);
alter table public.rj_training_evolution_allocations enable row level security;
revoke all on public.rj_training_evolution_allocations from public,anon,authenticated;

create or replace function public.rj530_officer(d uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
 select 1 from public.departments a join public.memberships m
 on m.department_id=a.id and m.user_id=auth.uid() and m.status='active'
 where a.id=d and a.verified and a.archived_at is null
 and (m.role='admin' or exists(select 1 from public.rj_officer_permissions p
 where p.department_id=d and p.user_id=auth.uid() and p.permission='training')))
 and coalesce(public.rj_module(d,'training_records'),false)
$$;

-- Internal canonical source: only existing, credited general training.
-- Hosted records use event/member identity; independent records use their own ID.
create or replace function public.rj530_sources(d uuid)
returns table(kind text,source_id uuid,user_id uuid,department_id uuid,title text,provider text,completed_on date,minutes integer)
language sql stable security definer set search_path='' as $$
 select 'event'::text,e.id,r.user_id,e.department_id,e.title::text,a.name::text,
 (e.starts_at at time zone 'UTC')::date,r.minutes::integer
 from public.rj_training_events e join public.rj_training_records r on r.event_id=e.id
 join public.departments a on a.id=e.department_id
 where (d is null or e.department_id=d) and not e.cancelled and e.starts_at<=now()
 union all
 select 'manual'::text,m.id,m.user_id,m.department_id,m.title::text,m.provider::text,
 m.completed_on::date,m.minutes::integer
 from public.rj_manual_training m where (d is null or m.department_id=d) and m.status='verified'
$$;

create or replace function public.rj530_sessions(d uuid,y integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.rj530_officer(d) is distinct from true then raise exception 'Training officer required' using errcode='42501';end if;
 if y is null or y not between 1900 and 2100 then raise exception 'Invalid year';end if;
 return coalesce((select jsonb_agg(to_jsonb(s) order by s.completed_on desc,s.title,s.kind) from (
 select kind,coalesce(case when kind='event' then source_id else null end,(array_agg(source_id order by source_id))[1]) as source_id,
 title,provider,completed_on,count(*) as attendance_count,max(minutes) as max_minutes
 from public.rj530_sources(d) where extract(year from completed_on)=y
 group by kind,case when kind='event' then source_id else null end, title,provider,completed_on
 ) s),'[]'::jsonb);
end $$;

create or replace function public.rj530_load(d uuid,k text,s uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare anchor record;
begin
 if public.rj530_officer(d) is distinct from true then raise exception 'Training officer required' using errcode='42501';end if;
 select * into anchor from public.rj530_sources(d) x where x.kind=k and x.source_id=s limit 1;
 if not found then raise exception 'Verified training session not found';end if;
 return jsonb_build_object('title',anchor.title,'provider',anchor.provider,'completed_on',anchor.completed_on,'kind',k,'rows',
 coalesce((select jsonb_agg(jsonb_build_object('source_id',x.source_id,'user_id',x.user_id,'name',coalesce(p.display_name,'Former member'),
 'minutes',x.minutes,'editable',x.user_id<>auth.uid() or public.rj529a_self_review(d),
 'revision',coalesce(t.revision,0),'evolutions',coalesce(t.evolutions,'[]'::jsonb))
 order by p.display_name,x.source_id,x.user_id)
 from public.rj530_sources(d) x join public.profiles p on p.id=x.user_id
 left join public.rj_training_evolution_allocations t on t.kind=x.kind and t.source_id=x.source_id and t.user_id=x.user_id and t.department_id=d
 where x.kind=k and ((k='event' and x.source_id=s) or (k='manual' and x.title=anchor.title and x.provider is not distinct from anchor.provider and x.completed_on=anchor.completed_on))
 ),'[]'::jsonb));
end $$;

create or replace function public.rj530_save(d uuid,k text,s uuid,changes jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare snapshot jsonb; item jsonb; parent jsonb; ev jsonb; sid uuid; uid uuid; rev integer; total integer; n integer:=0;
 old public.rj_training_evolution_allocations%rowtype;
begin
 if public.rj530_officer(d) is distinct from true then raise exception 'Training officer required' using errcode='42501';end if;
 if changes is null or jsonb_typeof(changes)<>'array' or jsonb_array_length(changes) not between 1 and 500 then raise exception 'Invalid attendance changes';end if;
 -- Serialize all evolution edits in this department, including manual groups whose anchor can change.
 perform pg_advisory_xact_lock(hashtextextended('rj530:'||d::text,0));
 snapshot:=public.rj530_load(d,k,s);
 if (select count(*) from jsonb_array_elements(changes)) <>
    (select count(distinct (a->>'source_id',a->>'user_id')) from jsonb_array_elements(changes) a)
 then raise exception 'Duplicate attendance record';end if;
 for item in select value from jsonb_array_elements(changes) loop
  sid:=(item->>'source_id')::uuid;uid:=(item->>'user_id')::uuid;rev:=(item->>'expected')::integer;
  select value into parent from jsonb_array_elements(snapshot->'rows') where value->>'source_id'=sid::text and value->>'user_id'=uid::text;
  if not found or (parent->>'editable')::boolean is distinct from true then raise exception 'Attendance record unavailable or independent review required' using errcode='42501';end if;
  if rev is distinct from (parent->>'revision')::integer then raise exception 'Record changed; reopen before saving';end if;
  if jsonb_typeof(item->'evolutions') is distinct from 'array' or jsonb_array_length(item->'evolutions')>50 then raise exception 'Invalid evolution list';end if;
  total:=0;
  for ev in select value from jsonb_array_elements(item->'evolutions') loop
   if jsonb_typeof(ev) is distinct from 'object' or jsonb_typeof(ev->'title') is distinct from 'string'
    or char_length(btrim(ev->>'title')) not between 1 and 160
    or coalesce(ev->>'category','') not in ('Fire','EMS','Rescue','Safety','Equipment','Administration','Other')
    or jsonb_typeof(ev->'minutes') is distinct from 'number' or (ev->>'minutes') !~ '^[0-9]{1,4}$'
    or (ev->>'minutes')::integer not between 1 and 1440
    or jsonb_typeof(ev->'instructor') is distinct from 'string' or char_length(ev->>'instructor')>160
    or jsonb_typeof(ev->'objectives') is distinct from 'string' or char_length(ev->>'objectives')>2000
    or jsonb_typeof(ev->'equipment') is distinct from 'string' or char_length(ev->>'equipment')>250
    or (ev-array['title','category','minutes','instructor','objectives','equipment']) <> '{}'::jsonb
   then raise exception 'Invalid evolution details';end if;
   total:=total+(ev->>'minutes')::integer;
  end loop;
  -- Lock the actual source record to prevent a concurrent attendance correction during save.
  if k='event' then
   perform 1 from public.rj_training_events e where e.id=sid and e.department_id=d and not e.cancelled and e.starts_at<=now() for share;
   if not found then raise exception 'Training no longer available';end if;
   select r.minutes into n from public.rj_training_records r where r.event_id=sid and r.user_id=uid for share;
  else
   select m.minutes into n from public.rj_manual_training m where m.id=sid and m.department_id=d and m.user_id=uid and m.status='verified' for share;
  end if;
  if not found or n is null or total>n then raise exception 'Evolution minutes exceed verified attendance; correct attendance or reduce allocation';end if;
  select * into old from public.rj_training_evolution_allocations t where t.kind=k and t.source_id=sid and t.user_id=uid for update;
  if found and (old.department_id<>d or old.revision<>rev) then raise exception 'Record changed; reopen before saving';end if;
  if not found and rev<>0 then raise exception 'Record changed; reopen before saving';end if;
  insert into public.rj_training_evolution_allocations(kind,source_id,user_id,department_id,evolutions,updated_by)
  values(k,sid,uid,d,item->'evolutions',auth.uid())
  on conflict(kind,source_id,user_id) do update set evolutions=excluded.evolutions,revision=public.rj_training_evolution_allocations.revision+1,updated_by=excluded.updated_by,updated_at=clock_timestamp();
  insert into public.audit_log(department_id,actor,action,detail)
  values(d,auth.uid(),'training evolution allocation updated',jsonb_build_object('kind',k,'source_id',sid,'member_id',uid,'old_evolutions',coalesce(old.evolutions,'[]'::jsonb),'evolutions',item->'evolutions','self_review',uid=auth.uid()));
 end loop;
 return jsonb_array_length(changes);
end $$;

-- Individual history: own verified records across departments or officer-selected
-- records from the hosting department. Do not expose other attendees' identities.
create or replace function public.rj530_report(d uuid,u uuid,y integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or u is null or (u<>auth.uid() and public.rj530_officer(d) is distinct from true) then
 raise exception 'Training record access denied' using errcode='42501';end if;
 if y is null or y not between 1900 and 2100 then raise exception 'Invalid year';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('kind',x.kind,'source_id',x.source_id,'title',x.title,'provider',x.provider,'completed_on',x.completed_on,
 'minutes',x.minutes,'evolutions',t.evolutions,'allocation_valid',coalesce((select sum((e->>'minutes')::integer) from jsonb_array_elements(t.evolutions) e),0)<=x.minutes)
 order by x.completed_on desc,x.title)
 from public.rj530_sources(d) x join public.rj_training_evolution_allocations t on t.kind=x.kind and t.source_id=x.source_id and t.user_id=x.user_id and t.department_id=x.department_id
 where x.user_id=u and extract(year from x.completed_on)=y and jsonb_array_length(t.evolutions)>0),'[]'::jsonb);
end $$;
revoke all on function public.rj530_officer(uuid),public.rj530_sources(uuid),public.rj530_sessions(uuid,integer),public.rj530_load(uuid,text,uuid),public.rj530_save(uuid,text,uuid,jsonb),public.rj530_report(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.rj530_sessions(uuid,integer),public.rj530_load(uuid,text,uuid),public.rj530_save(uuid,text,uuid,jsonb),public.rj530_report(uuid,uuid,integer) to authenticated;
notify pgrst,'reload schema';
commit;
select to_regprocedure('public.rj530_save(uuid,text,uuid,jsonb)') is not null as evolution_save_ready,
 to_regprocedure('public.rj530_report(uuid,uuid,integer)') is not null as evolution_report_ready;
