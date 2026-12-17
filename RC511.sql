-- ReadyJake RC511: Department-managed personnel. Run after backing up the database.
-- Existing registered profile IDs and all existing operational foreign keys are preserved.
begin;
set local lock_timeout='10s';

-- Fail safely if a core roster/report is written to require an authentication row.
do $$
declare f record;
begin
 for f in
 select p.proname, pg_get_functiondef(p.oid) as definition
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.prokind='f'
 and p.proname in ('rj_personnel_roster','rj_officer_roster',
 'rj_training_participants','rj_call_roster','rj_incident_attendance_workspace',
 'rj_beta_report','rj_verify_training','rj_enter_manual','rj_back_attendance',
 'rj_submit_qualification','rj_inventory_assign')
 loop
  if regexp_replace(f.definition,'["[:space:]]','','g') ~* 'auth\.users'
  then raise exception 'RC511 needs a compatibility review of % (references auth.users). Nothing changed.',f.proname;
  end if;
 end loop;
end $$;

-- A registered profile still has its original UUID and an auth.users foreign key.
-- A managed profile has an independent UUID and no authentication identity.
alter table public.profiles add column if not exists department_managed boolean not null default false;
alter table public.profiles add column if not exists registered_auth_id uuid
 generated always as (case when department_managed then null::uuid else id end) stored;
alter table public.profiles drop constraint if exists profiles_registered_auth_id_fkey;
alter table public.profiles add constraint profiles_registered_auth_id_fkey
 foreign key (registered_auth_id) references auth.users(id) on delete cascade;
alter table public.profiles drop constraint if exists profiles_id_fkey;

-- Only trusted database routines can create a managed identity.
-- The marker and profile identifier cannot be changed through ordinary profile edits.
create or replace function public.rj511_guard_profile()
returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' then
  if new.department_managed is distinct from old.department_managed
   or new.id is distinct from old.id then
   raise exception 'Profile identity cannot be changed';
  end if;
 elsif new.department_managed and current_user not in ('postgres','supabase_admin') then
  raise exception 'Managed members must be created by the authorized department routine';
 end if;
 return new;
end $$;
drop trigger if exists rj511_guard_profile on public.profiles;
create trigger rj511_guard_profile before insert or update on public.profiles
 for each row execute function public.rj511_guard_profile();

-- Optional administrative contact data, never readable directly by app clients.
create table if not exists public.rj_managed_members (
 department_id uuid not null,
 user_id uuid primary key,
 joined_on date,
 phone text not null default '' check(length(phone)<=80),
 email text not null default '' check(length(email)<=254),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 foreign key(department_id,user_id) references public.memberships(department_id,user_id)
);
alter table public.rj_managed_members enable row level security;
revoke all on public.rj_managed_members from public,anon,authenticated;

-- Managed identities cannot be administrators or belong to an unrelated department.
create or replace function public.rj511_guard_membership()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.profiles p where p.id=new.user_id and p.department_managed) then
  perform 1 from public.profiles p where p.id=new.user_id for update;
  if new.role::text<>'member' or exists(
    select 1 from public.memberships m where m.user_id=new.user_id
    and m.department_id<>new.department_id
  ) then raise exception 'Managed profiles may only hold a member role in their own department'; end if;
 end if;
 return new;
end $$;
drop trigger if exists rj511_guard_membership on public.memberships;
create trigger rj511_guard_membership before insert or update on public.memberships
 for each row execute function public.rj511_guard_membership();

create or replace function public.rj511_guard_permissions()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.profiles p where p.id=new.user_id and p.department_managed)
 then raise exception 'Managed profiles cannot hold login permissions'; end if;
 return new;
end $$;
drop trigger if exists rj511_guard_permissions on public.rj_officer_permissions;
create trigger rj511_guard_permissions before insert or update on public.rj_officer_permissions
 for each row execute function public.rj511_guard_permissions();

create or replace function public.rj511_add_member(d uuid,n text,rank uuid,radio text,joined date,phone text,email text)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=gen_random_uuid(); clean text:=btrim(coalesce(n,''));
begin
 if auth.uid() is null or public.is_admin(d) is distinct from true
 or public.is_member(d) is distinct from true
 or not exists(select 1 from public.departments x where x.id=d and x.verified and x.archived_at is null)
 then raise exception 'Department administrator required'; end if;
 if length(clean) not between 2 and 100 or length(coalesce(radio,''))>24
 or length(coalesce(phone,''))>80 or length(coalesce(email,''))>254
 or joined>current_date then raise exception 'Invalid member details'; end if;
 if rank is not null and not exists(select 1 from public.ranks r where r.department_id=d and r.id=rank and not r.archived)
 then raise exception 'Choose an active department rank'; end if;
 -- Serializes duplicate checks within a department.
 perform pg_advisory_xact_lock(hashtextextended(d::text,511));
 if exists(select 1 from public.memberships m join public.profiles p on p.id=m.user_id
 where m.department_id=d and lower(btrim(p.display_name))=lower(clean) and m.status in ('active','pending'))
 then raise exception 'A member with this name already exists. Check the roster before adding a duplicate.'; end if;
 insert into public.profiles(id,display_name,department_managed) values(u,clean,true);
 insert into public.memberships(department_id,user_id,status,role,rank_id)
 values(d,u,'active','member',rank);
 if nullif(btrim(coalesce(radio,'')),'') is not null then
  perform public.rj_set_radio(d,u,btrim(radio));
 end if;
 insert into public.rj_managed_members(department_id,user_id,joined_on,phone,email,created_by)
 values(d,u,joined,btrim(coalesce(phone,'')),btrim(coalesce(email,'')),auth.uid());
 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'department managed member added',jsonb_build_object('member',u));
 return u;
end $$;

create or replace function public.rj511_managed_list(d uuid)
returns table(user_id uuid,joined_on date,phone text,email text)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or public.is_member(d) is distinct from true
 or not exists(select 1 from public.departments x where x.id=d and x.verified and x.archived_at is null)
 then raise exception 'Department membership required'; end if;
 return query select m.user_id,
 case when public.is_admin(d) then m.joined_on end,
 case when public.is_admin(d) then m.phone end,
 case when public.is_admin(d) then m.email end
 from public.rj_managed_members m where m.department_id=d;
end $$;

create or replace function public.rj511_edit_member(d uuid,u uuid,n text,joined date,phone text,email text)
returns void language plpgsql security definer set search_path='' as $$
declare clean text:=btrim(coalesce(n,''));
begin
 if auth.uid() is null or public.is_admin(d) is distinct from true
 or public.is_member(d) is distinct from true
 or not exists(select 1 from public.departments x where x.id=d and x.verified and x.archived_at is null)
 then raise exception 'Department administrator required'; end if;
 if length(clean) not between 2 and 100 or length(coalesce(phone,''))>80 or length(coalesce(email,''))>254 or joined>current_date
 then raise exception 'Invalid member details'; end if;
 perform pg_advisory_xact_lock(hashtextextended(d::text,511));
 perform 1 from public.rj_managed_members m where m.department_id=d and m.user_id=u for update;
 if not found then raise exception 'Managed member not found'; end if;
 if exists(select 1 from public.memberships m join public.profiles p on p.id=m.user_id where m.department_id=d
 and m.user_id<>u and lower(btrim(p.display_name))=lower(clean) and m.status in ('active','pending'))
 then raise exception 'A member with this name already exists'; end if;
 update public.profiles p set display_name=clean where p.id=u and p.department_managed;
 if not found then raise exception 'Managed profile not found'; end if;
 update public.rj_managed_members m set joined_on=joined,phone=btrim(coalesce(rj511_edit_member.phone,'')),email=btrim(coalesce(rj511_edit_member.email,''))
 where m.department_id=d and m.user_id=u;
 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'department managed member updated',jsonb_build_object('member',u));
end $$;

revoke all on function public.rj511_add_member(uuid,text,uuid,text,date,text,text) from public,anon,authenticated;
revoke all on function public.rj511_edit_member(uuid,uuid,text,date,text,text) from public,anon,authenticated;
revoke all on function public.rj511_managed_list(uuid) from public,anon,authenticated;
grant execute on function public.rj511_add_member(uuid,text,uuid,text,date,text,text) to authenticated;
grant execute on function public.rj511_edit_member(uuid,uuid,text,date,text,text) to authenticated;
grant execute on function public.rj511_managed_list(uuid) to authenticated;
revoke all on function public.rj511_guard_profile() from public,anon,authenticated;
revoke all on function public.rj511_guard_membership() from public,anon,authenticated;
revoke all on function public.rj511_guard_permissions() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
