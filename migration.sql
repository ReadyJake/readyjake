begin;
alter table public.rj_officer_permissions drop constraint rj_officer_permissions_permission_check;
alter table public.rj_officer_permissions add constraint rj_officer_permissions_permission_check check(permission in ('training','events','attendance','qualifications','equipment','treasurer','secretary','station','network','electronics'));
create or replace function public.rj_set_permission(d uuid,u uuid,k text,enabled boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin(d) or enabled is null or k is null or k not in ('training','events','attendance','qualifications','equipment','treasurer','secretary','station','network','electronics') or not exists(select 1 from public.memberships where department_id=d and user_id=u and status='active') then raise exception 'Not authorized or invalid member/permission'; end if;
 if enabled then insert into public.rj_officer_permissions values(d,u,k) on conflict do nothing; else delete from public.rj_officer_permissions where department_id=d and user_id=u and permission=k; end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'officer permission changed',jsonb_build_object('member',u,'permission',k,'enabled',enabled));
end $$;

alter table public.rj_issued_equipment
 add column electronic_id text not null default '',
 add column programmed_on date,
 add column firmware text not null default '',
 add column battery_condition text not null default '',
 add column battery_replace_on date,
 add column warranty_until date,
 add column verified_on date;

create function public.rj_electronics_category(c text) returns boolean language sql immutable set search_path='' as $$
 select c in ('Portable radio','Mobile radio','Pager','Thermal imaging / FLIR','Computer / tablet','Base station / repeater','Battery / charger','Other electronics')
$$;
create function public.rj_electronics_manage(d uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.rj_module(d,'inventory') and (public.rj_can(d,'electronics') or public.rj_can(d,'equipment'))
$$;
create table public.rj_electronics_history(
 id bigint generated always as identity primary key,
 equipment_id uuid not null references public.rj_issued_equipment(id),
 department_id uuid not null references public.departments(id),
 actor uuid references public.profiles(id),
 action text not null,
 detail jsonb not null,
 recorded_at timestamptz not null default now()
);
alter table public.rj_electronics_history enable row level security;
revoke all on public.rj_electronics_history from public,anon,authenticated;

create function public.rj_electronics_overview(d uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.rj_electronics_manage(d) then raise exception 'Not authorized'; end if;
 return jsonb_build_object(
 'assets',coalesce((select jsonb_agg(to_jsonb(x) order by x.item,x.asset_number) from public.rj_issued_equipment x where x.department_id=d and public.rj_electronics_category(x.category)),'[]'::jsonb),
 'members',coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'name',public.rj_identity(d,m.user_id)) order by public.rj_identity(d,m.user_id)) from public.memberships m where m.department_id=d and m.status='active'),'[]'::jsonb),
 'apparatus',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'name',a.unit_number||' · '||a.name) order by a.unit_number) from public.rj_apparatus a where a.department_id=d and a.status<>'Retired'),'[]'::jsonb));
end $$;

-- Atomic single/batch save. Existing assignments are never changed here.
create function public.rj_electronics_save(d uuid,e uuid,items jsonb) returns integer language plpgsql security definer set search_path='' as $$
declare j jsonb; x public.rj_issued_equipment%rowtype; n public.rj_issued_equipment%rowtype; cnt integer:=0; saved uuid;
begin
 if not public.rj_electronics_manage(d) then raise exception 'Not authorized'; end if;
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 250 or (e is not null and jsonb_array_length(items)<>1) then raise exception 'Expected 1–250 items'; end if;
 perform pg_advisory_xact_lock(hashtext('rj-electronics:'||d::text));
 for j in select value from jsonb_array_elements(items) loop
  if e is not null then
   select * into x from public.rj_issued_equipment where id=e and department_id=d and public.rj_electronics_category(category) for update;
   if not found then raise exception 'Equipment unavailable'; end if;
  else
   x:=null;
  end if;
  n:=jsonb_populate_record(x,j);
  if not coalesce(public.rj_electronics_category(n.category),false) or coalesce(length(trim(n.item)),0) not between 1 and 150 then raise exception 'Valid equipment name and category required'; end if;
  if exists(select 1 from public.rj_issued_equipment a where a.department_id=d and a.id is distinct from e and ((nullif(trim(n.asset_number),'') is not null and lower(trim(a.asset_number))=lower(trim(n.asset_number))) or (nullif(trim(n.serial_number),'') is not null and lower(trim(a.serial_number))=lower(trim(n.serial_number)) and lower(trim(a.manufacturer))=lower(trim(coalesce(n.manufacturer,'')))))) then raise exception 'Duplicate equipment number or manufacturer/serial: %',n.item; end if;
  if e is null then
   insert into public.rj_issued_equipment(department_id,item,category,asset_number,manufacturer,model,serial_number,location,service_section,condition,purchased_on,replacement_on,replacement_cost,inspection_due,notes,electronic_id,programmed_on,firmware,battery_condition,battery_replace_on,warranty_until,verified_on)
   values(d,trim(n.item),n.category,coalesce(n.asset_number,''),coalesce(n.manufacturer,''),coalesce(n.model,''),coalesce(n.serial_number,''),coalesce(n.location,''),coalesce(n.service_section,'unclassified'),coalesce(n.condition,'Unknown'),n.purchased_on,n.replacement_on,n.replacement_cost,n.inspection_due,coalesce(n.notes,''),coalesce(n.electronic_id,''),n.programmed_on,coalesce(n.firmware,''),coalesce(n.battery_condition,''),n.battery_replace_on,n.warranty_until,n.verified_on) returning id into saved;
  else
   update public.rj_issued_equipment set item=trim(n.item),category=n.category,asset_number=n.asset_number,manufacturer=n.manufacturer,model=n.model,serial_number=n.serial_number,location=n.location,service_section=n.service_section,condition=n.condition,purchased_on=n.purchased_on,replacement_on=n.replacement_on,replacement_cost=n.replacement_cost,inspection_due=n.inspection_due,notes=n.notes,electronic_id=n.electronic_id,programmed_on=n.programmed_on,firmware=n.firmware,battery_condition=n.battery_condition,battery_replace_on=n.battery_replace_on,warranty_until=n.warranty_until,verified_on=n.verified_on where id=e;
   saved:=e;
  end if;
  insert into public.rj_electronics_history(equipment_id,department_id,actor,action,detail) values(saved,d,auth.uid(),case when e is null then 'Added' else 'Updated' end,jsonb_build_object('item',n.item,'category',n.category,'condition',n.condition));
  cnt:=cnt+1;
 end loop;
 return cnt;
end $$;

-- Direct member, apparatus, or stock/station assignment.
create function public.rj_electronics_assign(e uuid,u uuid,a uuid,l text,dt date) returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_issued_equipment%rowtype;
begin
 select * into x from public.rj_issued_equipment where id=e for update;
 if not found or not public.rj_electronics_manage(x.department_id) or not coalesce(public.rj_electronics_category(x.category),false) then raise exception 'Not authorized'; end if;
 if dt is null or dt>current_date or (x.user_id is not null and x.issued_on>dt) or (u is not null and a is not null) then raise exception 'Invalid assignment'; end if;
 if (u is not null or a is not null) and (x.condition in ('Retired','Out of service','Needs repair') or x.replacement_on<current_date) then raise exception 'Equipment unavailable'; end if;
 if u is not null and not public.rj_active_member(x.department_id,u) then raise exception 'Member unavailable'; end if;
 if a is not null and not exists(select 1 from public.rj_apparatus where id=a and department_id=x.department_id and status<>'Retired') then raise exception 'Apparatus unavailable'; end if;
 if x.user_id is not null then
  insert into public.rj_equipment_assignment_history(department_id,equipment_id,member_id,issued_on,returned_on,recorded_by) values(x.department_id,e,x.user_id,x.issued_on,coalesce(x.returned_on,dt),auth.uid());
 end if;
 update public.rj_issued_equipment set user_id=u,apparatus_id=a,location=coalesce(trim(l),''),issued_on=case when u is null then null else dt end,returned_on=null where id=e;
 insert into public.rj_electronics_history(equipment_id,department_id,actor,action,detail) values(e,x.department_id,auth.uid(),'Assignment',jsonb_build_object('from_member',x.user_id,'from_apparatus',x.apparatus_id,'from_location',x.location,'to_member',u,'to_apparatus',a,'to_location',l,'date',dt));
end $$;
create function public.rj_electronics_log(e uuid,n text) returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_issued_equipment%rowtype;
begin
 select * into x from public.rj_issued_equipment where id=e for update;
 if not found or not public.rj_electronics_manage(x.department_id) or not coalesce(public.rj_electronics_category(x.category),false) then raise exception 'Not authorized'; end if;
 if coalesce(length(trim(n)),0) not between 1 and 4000 then raise exception 'Enter a service note'; end if;
 insert into public.rj_electronics_history(equipment_id,department_id,actor,action,detail) values(e,x.department_id,auth.uid(),'Service / repair',jsonb_build_object('note',trim(n)));
end $$;
create function public.rj_electronics_history_for(e uuid) returns setof public.rj_electronics_history language sql stable security definer set search_path='' as $$
 select h.* from public.rj_electronics_history h join public.rj_issued_equipment x on x.id=h.equipment_id and x.department_id=h.department_id where h.equipment_id=e and public.rj_electronics_category(x.category) and public.rj_electronics_manage(h.department_id) order by h.recorded_at desc
$$;
revoke all on function public.rj_electronics_category(text),public.rj_electronics_manage(uuid),public.rj_electronics_overview(uuid),public.rj_electronics_save(uuid,uuid,jsonb),public.rj_electronics_assign(uuid,uuid,uuid,text,date),public.rj_electronics_log(uuid,text),public.rj_electronics_history_for(uuid) from public,anon,authenticated;
grant execute on function public.rj_electronics_overview(uuid),public.rj_electronics_save(uuid,uuid,jsonb),public.rj_electronics_assign(uuid,uuid,uuid,text,date),public.rj_electronics_log(uuid,text),public.rj_electronics_history_for(uuid) to authenticated;
commit;
