-- ReadyJake RC539: link a department-managed record to a verified login.
-- Run after RC511 and RC537. Back up first. All conversions are atomic.
begin;
set local lock_timeout='10s';

create table if not exists public.rj539_member_conversions (
 department_id uuid not null,
 managed_id uuid primary key,
 registered_id uuid not null,
 joined_on date,
 phone text not null default '',
 email text not null default '',
 converted_by uuid not null,
 converted_at timestamptz not null default now(),
 original_membership jsonb not null,
 original_profile jsonb not null,
 moved_rows jsonb not null default '{}'::jsonb,
 unique(department_id,registered_id)
);
alter table public.rj539_member_conversions enable row level security;
revoke all on public.rj539_member_conversions from public,anon,authenticated;

create or replace function public.rj539_admin(d uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
  select 1 from public.departments a join public.memberships m on m.department_id=a.id
  where a.id=d and a.verified and a.archived_at is null
  and m.user_id=auth.uid() and m.status='active' and m.role='admin'
 )
$$;
revoke all on function public.rj539_admin(uuid) from public,anon,authenticated;

-- Only an exact, confirmed email and a membership request in THIS department
-- can be matched. Never disclose unrelated registered accounts.
create or replace function public.rj539_candidate(d uuid,u uuid)
returns table(user_id uuid,display_name text,email text,status text)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.rj539_admin(d) is distinct from true then raise exception 'Department administrator required'; end if;
 return query
 select p.id,p.display_name::text,a.email::text,m.status::text
 from public.rj_managed_members mm
 join public.profiles oldp on oldp.id=mm.user_id and oldp.department_managed
 join public.memberships oldm on oldm.department_id=mm.department_id and oldm.user_id=mm.user_id and oldm.status='active'
 join auth.users a on lower(btrim(a.email))=lower(btrim(mm.email)) and a.email_confirmed_at is not null
 join public.profiles p on p.id=a.id and not p.department_managed
 join public.memberships m on m.user_id=p.id and m.department_id=mm.department_id
 where mm.department_id=d and mm.user_id=u and btrim(mm.email)<>'' and m.status in ('pending','active')
 and m.role='member' and p.id<>u
 and not exists(select 1 from public.rj539_member_conversions c where c.department_id=d and c.registered_id=p.id)
 and not exists(select 1 from public.rj_managed_members other
  where other.department_id=d and other.user_id<>u and lower(btrim(other.email))=lower(btrim(mm.email)));
end $$;
revoke all on function public.rj539_candidate(uuid,uuid) from public,anon,authenticated;
grant execute on function public.rj539_candidate(uuid,uuid) to authenticated;

-- Stored contact information remains available to the department after linking.
create or replace function public.rj539_contact(d uuid,u uuid)
returns table(joined_on date,phone text,email text,converted_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.rj539_admin(d) is distinct from true then raise exception 'Department administrator required';end if;
 return query select c.joined_on,c.phone,c.email,c.converted_at
 from public.rj539_member_conversions c where c.department_id=d and c.registered_id=u;
end $$;
revoke all on function public.rj539_contact(uuid,uuid) from public,anon,authenticated;
grant execute on function public.rj539_contact(uuid,uuid) to authenticated;

-- Prevent restoring the retired managed identity from a stale admin screen.
create or replace function public.rj539_guard_retired()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.rj539_member_conversions c where c.managed_id=new.user_id) then
  raise exception 'This profile has been converted to a registered account. Refresh the roster.';
 end if;
 return new;
end $$;
revoke all on function public.rj539_guard_retired() from public,anon,authenticated;
drop trigger if exists rj539_guard_retired on public.memberships;
create trigger rj539_guard_retired before insert or update on public.memberships
for each row execute function public.rj539_guard_retired();

-- Warn the administrator when a pending/active registered member has a
-- matching managed profile, before approving a separate membership.
create or replace function public.rj539_managed_matches(d uuid,v uuid)
returns table(user_id uuid,display_name text)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.rj539_admin(d) is distinct from true then raise exception 'Department administrator required';end if;
 return query select mm.user_id,p.display_name::text
 from public.rj_managed_members mm join public.profiles p on p.id=mm.user_id and p.department_managed
 join public.memberships oldm on oldm.department_id=d and oldm.user_id=mm.user_id and oldm.status='active'
 join public.memberships m on m.department_id=d and m.user_id=v and m.status in ('pending','active')
 join auth.users a on a.id=v and a.email_confirmed_at is not null
 where mm.department_id=d and btrim(mm.email)<>'' and lower(btrim(mm.email))=lower(btrim(a.email));
end $$;
revoke all on function public.rj539_managed_matches(uuid,uuid) from public,anon,authenticated;
grant execute on function public.rj539_managed_matches(uuid,uuid) to authenticated;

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
  radio_id=coalesce(nullif(btrim(oldm.radio_id),''),newm.radio_id)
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
