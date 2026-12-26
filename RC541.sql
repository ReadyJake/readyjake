-- ReadyJake RC541 — multiple department-specific personnel callsigns.
-- Run after RC539; back up Supabase first. Existing primary radio IDs are retained.
begin;
set local lock_timeout='10s';
alter table public.memberships add column if not exists radio_aliases text[] not null default '{}'::text[];

create or replace function public.rj541_radio_normalize(v text)
returns text language sql immutable set search_path='' as $$
 select regexp_replace(upper(btrim(coalesce(v,''))),'[[:space:]-]+','','g')
$$;

-- Return only matchable, distinct IDs, preserving legacy primary values in storage.
create or replace function public.rj541_callsigns(primary_id text, aliases text[])
returns table(ident text) language sql immutable set search_path='' as $$
 select distinct n from unnest(array_prepend(primary_id,coalesce(aliases,'{}'::text[]))) a(v)
 cross join lateral (select public.rj541_radio_normalize(a.v) n) q
 where n ~ '^[A-Z]+[0-9]+$' and length(n)<=24
$$;

-- Protect assignments made through this and older roster/import paths.
-- Do not rewrite or reject unrelated edits to existing legacy memberships.
create or replace function public.rj541_radio_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare x text;
begin
 if tg_op='UPDATE' then
  if new.radio_id is not distinct from old.radio_id and new.radio_aliases is not distinct from old.radio_aliases
     and new.department_id=old.department_id and new.user_id=old.user_id and new.status=old.status then return new; end if;
 end if;
 if coalesce(cardinality(new.radio_aliases),0)>20 then raise exception 'Maximum 20 additional radio callsigns'; end if;
 foreach x in array coalesce(new.radio_aliases,'{}'::text[]) loop
  if public.rj541_radio_normalize(x) !~ '^[A-Z]+[0-9]+$' or length(public.rj541_radio_normalize(x))>24 then
   raise exception 'Radio callsigns must contain letters followed by digits (for example F1)';
  end if;
 end loop;
 select coalesce(array_agg(distinct public.rj541_radio_normalize(a.v) order by public.rj541_radio_normalize(a.v)),'{}'::text[])
 into new.radio_aliases from unnest(coalesce(new.radio_aliases,'{}'::text[])) a(v)
 where public.rj541_radio_normalize(a.v)<>public.rj541_radio_normalize(new.radio_id);
 if new.status='active' then
  perform pg_advisory_xact_lock(hashtextextended(new.department_id::text,541));
  select n.ident into x from public.rj541_callsigns(new.radio_id,new.radio_aliases) n
  where exists(select 1 from public.memberships m cross join lateral public.rj541_callsigns(m.radio_id,m.radio_aliases) other
    where m.department_id=new.department_id and m.user_id<>new.user_id and m.status='active' and other.ident=n.ident)
  limit 1;
  if found then raise exception 'Radio callsign % is already assigned to another active member in this department',x; end if;
 end if;
 return new;
end $$;
drop trigger if exists rj541_radio_guard on public.memberships;
create trigger rj541_radio_guard before insert or update of radio_id,radio_aliases,status,department_id,user_id on public.memberships
for each row execute function public.rj541_radio_guard();

create or replace function public.rj541_set_radios(d uuid,u uuid,p text,a text[])
returns void language plpgsql security definer set search_path='' as $$
declare m public.memberships%rowtype; primary_id text;
begin
 if public.rj539_admin(d) is distinct from true then raise exception 'Department administrator required';end if;
 select * into m from public.memberships where department_id=d and user_id=u for update;
 if not found then raise exception 'Member not found';end if;
 primary_id:=public.rj541_radio_normalize(p);
 -- Preserve a legacy nonstandard primary if unchanged; new IDs must be matchable.
 if coalesce(p,'')=coalesce(m.radio_id,'') then primary_id:=m.radio_id;
 elsif primary_id<>'' and (primary_id !~ '^[A-Z]+[0-9]+$' or length(primary_id)>24) then
  raise exception 'Primary callsign must contain letters followed by digits (for example K5)';
 end if;
 if m.status<>'active' and (coalesce(primary_id,'')<>'' or coalesce(cardinality(a),0)>0) then
  raise exception 'Only active members may receive callsigns; clear the fields to remove assignments';
 end if;
 update public.memberships set radio_id=coalesce(primary_id,''),radio_aliases=coalesce(a,'{}'::text[])
 where department_id=d and user_id=u;
 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'personnel radio callsigns updated',jsonb_build_object('member',u,'primary',primary_id,'aliases',a));
end $$;

-- One result per member; match any alias, never an ambiguous assignment.
-- Keep original dispatch lines as evidence and derive only pending attendance.
create or replace function public.rj541_radio_matches(d uuid,narrative text)
returns jsonb language sql stable security definer set search_path='' as $$
 with all_ids as (
  select m.user_id,ids.ident from public.memberships m
  cross join lateral public.rj541_callsigns(m.radio_id,m.radio_aliases) ids
  where m.department_id=d and m.status='active'
 ), unique_ids as (
  select ident from all_ids group by ident having count(*)=1
 ), lines as (
  select l,ord from regexp_split_to_table(coalesce(narrative,''),E'\\r?\\n') with ordinality t(l,ord)
 ), hits as (
  select a.user_id,a.ident,lines.l,lines.ord,
   case
    when lines.l ~* '(not responding|unable|cancel|requested|needed|no response|did not|will be|en route|responding)' then 0
    when lines.l ~* '(on scene|arrived on scene)' then 3
    when lines.l ~* '(stag(e|ed|ing)|standby|standing by|coverage)' and lines.l ~* '(station|quarters)' then 2
    when lines.l ~* '(stag(e|ed|ing)|standby|standing by)' then 1
    else 0 end as priority
  from all_ids a join unique_ids u using(ident) cross join lines
  where upper(lines.l) ~ ('(^|[^A-Z0-9])'||substring(a.ident from '^[A-Z]+')||'[[:blank:]-]*'||substring(a.ident from '[0-9]+$')||'([^A-Z0-9]|$)')
 ), names as (
  select user_id,array_agg(distinct ident order by ident) ids,max(priority) priority from hits group by user_id
 ), evidence as (
  select user_id,string_agg(l,E'\n' order by ord) evidence from (select distinct user_id,l,ord from hits) e group by user_id
 )
 select coalesce(jsonb_agg(jsonb_build_object(
  'user_id',n.user_id,'name',public.rj_identity(d,n.user_id),'radio_id',array_to_string(n.ids,', '),
  'radio_ids',n.ids,'evidence',e.evidence,'assignment',case n.priority when 3 then 'Scene' when 2 then 'Station' when 1 then 'Standby' end
 ) order by n.user_id),'[]'::jsonb) from names n join evidence e using(user_id)
$$;

-- Preserve the existing dispatch report authorization and original narrative.
create or replace function public.rj_dispatch_details(c uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare x public.rj_calls%rowtype; i public.rj_dispatch_imports%rowtype;
begin
 select * into x from public.rj_calls where id=c;
 if not found or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true then raise exception 'Not authorized';end if;
 select * into i from public.rj_dispatch_imports where call_id=c and department_id=x.department_id;
 if not found then return null;end if;
 return jsonb_build_object('incident_number',i.incident_number,'agency',i.agency,'imported_at',i.imported_at,'narrative',i.narrative,'candidates',public.rj541_radio_matches(x.department_id,i.narrative));
end $$;

-- Keep RC498 authorization, deduplication, and review-only attendance.
create or replace function public.rj_sync_radio_attendance(c uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare d uuid; report jsonb; r record; n integer:=0; inserted integer; has_dept boolean;
begin
 if auth.uid() is null then raise exception 'Sign-in required';end if;
 select department_id into d from public.rj_calls where id=c and not coalesce(cancelled,false);
 if d is null then return 0;end if;
 if not exists(select 1 from public.memberships m where m.department_id=d and m.user_id=auth.uid() and m.status='active' and (m.role='admin' or exists(select 1 from public.rj_officer_permissions p where p.department_id=d and p.user_id=auth.uid() and p.permission='attendance'))) then raise exception 'Attendance permission required';end if;
 perform pg_advisory_xact_lock(hashtextextended(c::text,498));
 report:=public.rj_dispatch_details(c);
 if report is null then return 0;end if;
 select exists(select 1 from information_schema.columns where table_schema='public' and table_name='rj_call_submissions' and column_name='department_id') into has_dept;
 for r in select * from jsonb_to_recordset(report->'candidates') as x(user_id uuid,assignment text) where x.assignment is not null loop
  if exists(select 1 from public.rj_call_attendance a where a.call_id=c and a.user_id=r.user_id) or exists(select 1 from public.rj_call_submissions s where s.call_id=c and s.user_id=r.user_id) then continue;end if;
  if has_dept then
   execute format('insert into public.rj_call_submissions(call_id,user_id,department_id,assignment,minutes,status) values ($1,$2,$3,%L,null,%L) on conflict do nothing',r.assignment,'pending') using c,r.user_id,d;
  else
   execute format('insert into public.rj_call_submissions(call_id,user_id,assignment,minutes,status) values ($1,$2,%L,null,%L) on conflict do nothing',r.assignment,'pending') using c,r.user_id;
  end if;
  get diagnostics inserted=row_count;n:=n+inserted;
 end loop;
 return n;
end $$;
revoke all on function public.rj541_radio_normalize(text),public.rj541_callsigns(text,text[]),public.rj541_radio_guard(),public.rj541_radio_matches(uuid,text),public.rj541_set_radios(uuid,uuid,text,text[]),public.rj_dispatch_details(uuid),public.rj_sync_radio_attendance(uuid) from public,anon,authenticated;
grant execute on function public.rj541_set_radios(uuid,uuid,text,text[]),public.rj_dispatch_details(uuid),public.rj_sync_radio_attendance(uuid) to authenticated;

-- Preserve aliases when converting a managed profile to its verified login.
create or replace function public.rj539_convert(d uuid,u uuid,v uuid)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='5s' as $$
declare
 oldm public.memberships%rowtype;
 newm public.memberships%rowtype;
 oldp public.profiles%rowtype;
 mm public.rj_managed_members%rowtype;
 item record; fk record; predicate text; exists_ref boolean;
 moved integer; total integer:=0; counts jsonb:='{}'::jsonb;
 step_name text:='identity checks';
begin
 if public.rj539_admin(d) is distinct from true then raise exception 'Department administrator required';end if;
 if u is null or v is null or u=v or v=auth.uid() then raise exception 'Choose a separate verified member account';end if;
 -- Serialize with managed-profile creation/edit and other conversions.
 perform pg_advisory_xact_lock(hashtextextended(d::text,511));
 perform 1 from public.profiles p where p.id in (u,v) order by p.id for update;
 perform 1 from public.memberships m where m.department_id=d and m.user_id in (u,v) order by m.user_id for update;
 select * into mm from public.rj_managed_members x where x.department_id=d and x.user_id=u for update;
 if not found then raise exception 'Managed member not found or already converted';end if;
 select * into oldp from public.profiles p where p.id=u and p.department_managed;
 if not found then raise exception 'Managed profile not found';end if;
 select * into oldm from public.memberships m where m.department_id=d and m.user_id=u and m.status='active' and m.role='member';
 if not found then raise exception 'Active managed membership required';end if;
 select * into newm from public.memberships m where m.department_id=d and m.user_id=v and m.status in ('active','pending') and m.role='member';
 if not found then raise exception 'Registered member must request membership first';end if;
 -- Lock auth email so it cannot change while the match is being approved.
 perform 1 from auth.users a where a.id=v and a.email_confirmed_at is not null for share;
 if not found or (select count(*) from public.rj539_candidate(d,u) x)<>1 or not exists(select 1 from public.rj539_candidate(d,u) x where x.user_id=v) then
  raise exception 'No eligible confirmed email match. Refresh the profile and check the membership request.';
 end if;
 if exists(select 1 from public.memberships m where m.user_id=u and m.department_id<>d) then raise exception 'Managed identity has another department; conversion stopped';end if;
 if exists(select 1 from public.rj_officer_permissions p where p.department_id=d and p.user_id=v) then raise exception 'Registered account already has officer permissions; review before conversion';end if;
 if oldm.rank_id is not null and newm.rank_id is not null and oldm.rank_id<>newm.rank_id then raise exception 'Both profiles have different ranks. Resolve them before converting.';end if;
 if nullif(btrim(oldm.radio_id),'') is not null and nullif(btrim(newm.radio_id),'') is not null and btrim(oldm.radio_id)<>btrim(newm.radio_id) then
  raise exception 'Both profiles have different radio identifiers. Resolve them before converting.';
 end if;
 -- Keep both memberships available while re-keying operational rows.
 update public.memberships m set status='active' where m.department_id=d and m.user_id=v;

 -- Discover the deployed schema rather than assuming a particular migration
 -- history. A managed UUID is unique to this person; shared-district records
 -- referencing it must follow the person as well. Include non-FK user_id
 -- columns used by some ReadyJake modules, plus actual identity foreign keys.
 -- Never rewrite audit history, authentication, or the managed/contact rows.
 for item in
  select distinct t.oid as table_oid,n.nspname as schema_name,t.relname as table_name,a.attname as column_name
  from pg_catalog.pg_class t join pg_catalog.pg_namespace n on n.oid=t.relnamespace
  join pg_catalog.pg_attribute a on a.attrelid=t.oid
  where n.nspname='public' and t.relkind in ('r','p') and not t.relispartition
    and a.attnum>0 and not a.attisdropped and a.attgenerated='' and a.atttypid='uuid'::regtype
    and t.relname not in ('profiles','memberships','rj_managed_members','rj539_member_conversions','audit_log')
    and (
      a.attname in ('user_id','member_id','personnel_id','responder_id','assigned_to','assignee_id')
      or exists(select 1 from pg_catalog.pg_constraint c
       cross join lateral unnest(c.conkey,c.confkey) as k(child_col,parent_col)
       join pg_catalog.pg_attribute pa on pa.attrelid=c.confrelid and pa.attnum=k.parent_col
       where c.contype='f' and c.conrelid=t.oid and k.child_col=a.attnum
       and ((c.confrelid='public.profiles'::regclass and pa.attname='id')
         or (c.confrelid='public.memberships'::regclass and pa.attname='user_id')))
    )
  order by n.nspname,t.relname,a.attname
 loop
  step_name:=item.table_name||'.'||item.column_name;
  -- Lock before updating so another conversion or record change cannot
  -- race the re-key of this table. Unique/FK failures roll everything back.
  execute format('lock table %I.%I in share row exclusive mode',item.schema_name,item.table_name);
  execute format('update %I.%I set %I=$1 where %I=$2',
   item.schema_name,item.table_name,item.column_name,item.column_name) using v,u;
  get diagnostics moved=row_count;
  if moved>0 then counts:=counts||jsonb_build_object(step_name,moved);total:=total+moved;end if;
 end loop;

 -- Detect undocumented scalar UUID references in ReadyJake's tables.
 -- Do not guess how to rewrite an unknown field or a generated column.
 for item in
  select n.nspname as schema_name,t.relname as table_name,a.attname as column_name
  from pg_catalog.pg_class t join pg_catalog.pg_namespace n on n.oid=t.relnamespace
  join pg_catalog.pg_attribute a on a.attrelid=t.oid
  where n.nspname='public' and t.relkind in ('r','p') and not t.relispartition
  and left(t.relname,3)='rj_' and t.relname not in ('rj_managed_members','rj539_member_conversions')
  and a.attnum>0 and not a.attisdropped and a.atttypid='uuid'::regtype
 loop
  step_name:=item.table_name||'.'||item.column_name;
  execute format('select exists(select 1 from %I.%I where %I=$1)',item.schema_name,item.table_name,item.column_name)
   into exists_ref using u;
  if exists_ref then raise exception 'Conversion stopped: unresolved record reference in %. Both profiles are unchanged.',step_name;end if;
 end loop;

 step_name:='contact archive';
 insert into public.rj539_member_conversions(department_id,managed_id,registered_id,joined_on,phone,email,converted_by,original_membership,original_profile,moved_rows)
 values(d,u,v,mm.joined_on,mm.phone,mm.email,auth.uid(),to_jsonb(oldm),to_jsonb(oldp),counts);
 delete from public.rj_managed_members x where x.department_id=d and x.user_id=u;

 -- Do not let ON DELETE CASCADE silently remove a record we could not
 -- re-key, including an unexpected FK to the membership's other columns.
 for fk in
  select c.oid,c.conrelid,n.nspname as schema_name,t.relname as table_name,c.conname
  from pg_catalog.pg_constraint c join pg_catalog.pg_class t on t.oid=c.conrelid
  join pg_catalog.pg_namespace n on n.oid=t.relnamespace
  where c.contype='f' and c.confrelid='public.memberships'::regclass
 loop
  select string_agg(format('child.%I=parent.%I',ca.attname,pa.attname),' and ') into predicate
  from pg_catalog.pg_constraint c cross join lateral unnest(c.conkey,c.confkey) k(child_col,parent_col)
  join pg_catalog.pg_attribute ca on ca.attrelid=c.conrelid and ca.attnum=k.child_col
  join pg_catalog.pg_attribute pa on pa.attrelid=c.confrelid and pa.attnum=k.parent_col
  where c.oid=fk.oid;
  step_name:=fk.schema_name||'.'||fk.table_name;
  execute format('lock table %I.%I in share row exclusive mode',fk.schema_name,fk.table_name);
  execute format('select exists(select 1 from %I.%I child join public.memberships parent on %s where parent.department_id=$1 and parent.user_id=$2)',
   fk.schema_name,fk.table_name,predicate) into exists_ref using d,u;
  if exists_ref then raise exception 'Conversion stopped: unresolved membership reference in %. No records changed.',step_name;end if;
 end loop;
 -- The former managed profile remains as an inactive historical identity
 -- for immutable audit references, but has no membership or login.
 step_name:='roster';
 delete from public.memberships m where m.department_id=d and m.user_id=u;
 update public.memberships m set rank_id=coalesce(oldm.rank_id,newm.rank_id),
  radio_id=coalesce(nullif(btrim(oldm.radio_id),''),newm.radio_id),
  radio_aliases=coalesce(oldm.radio_aliases,'{}'::text[])||coalesce(newm.radio_aliases,'{}'::text[])
 where m.department_id=d and m.user_id=v;
 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'department managed member converted',jsonb_build_object('managed_id',u,'registered_id',v,'moved_rows',counts));
 return jsonb_build_object('registered_id',v,'moved',total);
exception
 when unique_violation or foreign_key_violation or check_violation or not_null_violation then
  raise exception 'Conversion stopped at %: conflicting or incompatible records. Both profiles are unchanged; contact support before retrying.',step_name;
end $$;
revoke all on function public.rj539_convert(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.rj539_convert(uuid,uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
