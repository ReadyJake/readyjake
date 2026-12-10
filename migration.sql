begin;
-- Existing issued items become the inventory; no copying or duplicate assets.
alter table public.rj_issued_equipment alter column user_id drop not null;
alter table public.rj_issued_equipment
 add column manufacturer text not null default '',
 add column model text not null default '',
 add column serial_number text not null default '',
 add column category text not null default 'Other',
 add column location text not null default '',
 add column manufactured_on date,
 add column purchased_on date,
 add column in_service_on date,
 add column inspection_due date,
 add column condition text not null default 'Unknown' check(condition in ('Unknown','Serviceable','Needs repair','Out of service','Retired')),
 add column replacement_cost numeric(12,2) check(replacement_cost>=0),
 add column notes text not null default '';
-- Preserve existing duplicate numbers; enforce uniqueness on new/changed numbers.
create function public.rj_inventory_number_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if trim(new.asset_number)='' then return new; end if;
 if tg_op='UPDATE' then
  if new.asset_number=old.asset_number then return new; end if;
 end if;
 perform pg_advisory_xact_lock(hashtext(new.department_id::text || ':' || lower(trim(new.asset_number))));
 if exists(select 1 from public.rj_issued_equipment x where x.department_id=new.department_id and x.id<>new.id and lower(trim(x.asset_number))=lower(trim(new.asset_number))) then
  raise exception 'Equipment number already exists in this department';
 end if;
 return new;
end $$;
revoke all on function public.rj_inventory_number_guard() from public,anon,authenticated;
create trigger rj_inventory_number_guard before insert or update of asset_number on public.rj_issued_equipment for each row execute function public.rj_inventory_number_guard();
create policy rj_inventory_read on public.rj_issued_equipment for select to authenticated using(public.rj_can(department_id,'equipment') and public.rj_module(department_id,'inventory'));
create policy rj_inventory_insert on public.rj_issued_equipment for insert to authenticated with check(public.rj_can(department_id,'equipment') and public.rj_module(department_id,'inventory') and user_id is null);
create policy rj_inventory_update on public.rj_issued_equipment for update to authenticated using(public.rj_can(department_id,'equipment') and public.rj_module(department_id,'inventory')) with check(public.rj_can(department_id,'equipment') and public.rj_module(department_id,'inventory'));
grant update(manufacturer,model,serial_number,category,location,manufactured_on,purchased_on,in_service_on,inspection_due,condition,replacement_cost,notes) on public.rj_issued_equipment to authenticated;
create table public.rj_equipment_assignment_history(
 id bigint generated always as identity primary key,
 department_id uuid not null references public.departments(id),
 equipment_id uuid not null references public.rj_issued_equipment(id),
 member_id uuid not null references public.profiles(id),
 issued_on date, returned_on date,
 recorded_at timestamptz not null default now(),
 recorded_by uuid references public.profiles(id)
);
alter table public.rj_equipment_assignment_history enable row level security;
revoke all on public.rj_equipment_assignment_history from public,anon,authenticated;
grant select on public.rj_equipment_assignment_history to authenticated;
create policy rj_equipment_history_read on public.rj_equipment_assignment_history for select to authenticated using(member_id=auth.uid() or (public.rj_can(department_id,'equipment') and (public.rj_module(department_id,'inventory') or public.rj_module(department_id,'personnel'))));
create function public.rj_inventory_assign(e uuid,u uuid,dt date) returns void
language plpgsql security definer set search_path='' as $$
declare x public.rj_issued_equipment%rowtype;
begin
 select * into x from public.rj_issued_equipment where id=e for update;
 if not found or not public.rj_can(x.department_id,'equipment') or not public.rj_module(x.department_id,'inventory') then raise exception 'Not authorized'; end if;
 if dt is null or dt>current_date or (x.issued_on is not null and x.user_id is not null and dt<x.issued_on) then raise exception 'Invalid assignment date'; end if;
 if u is not null and (not public.rj_active_member(x.department_id,u) or x.condition in ('Retired','Out of service','Needs repair') or (x.replacement_on is not null and x.replacement_on<current_date)) then raise exception 'Member or equipment unavailable'; end if;
 if x.user_id is not null then
  insert into public.rj_equipment_assignment_history(department_id,equipment_id,member_id,issued_on,returned_on,recorded_by) values(x.department_id,e,x.user_id,x.issued_on,coalesce(x.returned_on,dt),auth.uid());
 end if;
 update public.rj_issued_equipment set user_id=u,issued_on=case when u is null then null else dt end,returned_on=null where id=e;
end $$;
revoke all on function public.rj_inventory_assign(uuid,uuid,date) from public,anon,authenticated;
grant execute on function public.rj_inventory_assign(uuid,uuid,date) to authenticated;
create or replace function public.rj_officer_roster(d uuid,k text) returns table(user_id uuid,display_name text) language sql stable security definer set search_path='' as $$
 select m.user_id,p.display_name from public.memberships m join public.profiles p on p.id=m.user_id where m.department_id=d and m.status='active' and k in ('training','events','attendance','qualifications','equipment') and public.rj_can(d,k) and case k when 'training' then (public.rj_module(d,'training_calendar') or public.rj_module(d,'training_records')) when 'events' then public.rj_module(d,'training_calendar') when 'attendance' then public.rj_module(d,'attendance') when 'equipment' then (public.rj_module(d,'personnel') or public.rj_module(d,'inventory'))
 else public.rj_module(d,'personnel') end order by p.display_name;
$$;

commit;
