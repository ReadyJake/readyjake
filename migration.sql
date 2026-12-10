begin;

create table public.rj_apparatus (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null references public.departments(id),
 unit_number text not null check(length(trim(unit_number)) between 1 and 40),
 name text not null check(length(trim(name)) between 1 and 150),
 kind text not null default 'Engine',
 model_year integer check(model_year between 1900 and 2200),
 manufacturer text not null default '',
 model text not null default '',
 vin text not null default '',
 plate text not null default '',
 station text not null default '',
 status text not null default 'Unknown' check(status in ('Unknown','In service','Limited service','Out of service','Retired')),
 inspection_interval integer not null default 7 check(inspection_interval between 1 and 365),
 notes text not null default '',
 unique(department_id,id)
);
create unique index rj_apparatus_unit_unique on public.rj_apparatus(department_id,lower(trim(unit_number)));

create table public.rj_apparatus_checks (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null,
 apparatus_id uuid not null,
 label text not null check(length(trim(label)) between 1 and 200),
 sort_order integer not null default 0,
 active boolean not null default true,
 foreign key(department_id,apparatus_id) references public.rj_apparatus(department_id,id)
);

create table public.rj_apparatus_inspections (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null,
 apparatus_id uuid not null,
 inspected_by uuid not null references public.profiles(id),
 inspected_at timestamptz not null default now(),
 mileage integer check(mileage>=0),
 engine_hours numeric(12,1) check(engine_hours>=0),
 results jsonb not null,
 result text not null check(result in ('pass','deficiency','incomplete')),
 notes text not null default '',
 foreign key(department_id,apparatus_id) references public.rj_apparatus(department_id,id)
);

create function public.rj_apparatus_manage(d uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select public.rj_can(d,'equipment') and public.rj_module(d,'apparatus')
$$;
revoke all on function public.rj_apparatus_manage(uuid) from public,anon,authenticated;
grant execute on function public.rj_apparatus_manage(uuid) to authenticated;

alter table public.rj_apparatus enable row level security;
alter table public.rj_apparatus_checks enable row level security;
alter table public.rj_apparatus_inspections enable row level security;
revoke all on public.rj_apparatus,public.rj_apparatus_checks,public.rj_apparatus_inspections from public,anon,authenticated;
grant select on public.rj_apparatus,public.rj_apparatus_checks,public.rj_apparatus_inspections to authenticated;
grant insert(department_id,unit_number,name,kind,model_year,manufacturer,model,vin,plate,station,status,inspection_interval,notes),update(unit_number,name,kind,model_year,manufacturer,model,vin,plate,station,status,inspection_interval,notes) on public.rj_apparatus to authenticated;
grant insert(department_id,apparatus_id,label,sort_order),update(label,sort_order,active) on public.rj_apparatus_checks to authenticated;

create policy rj_apparatus_read on public.rj_apparatus for select to authenticated using(public.is_member(department_id) and (public.rj_module(department_id,'apparatus') or public.rj_module(department_id,'inspections')));
create policy rj_apparatus_insert on public.rj_apparatus for insert to authenticated with check(public.rj_apparatus_manage(department_id));
create policy rj_apparatus_update on public.rj_apparatus for update to authenticated using(public.rj_apparatus_manage(department_id)) with check(public.rj_apparatus_manage(department_id));
create policy rj_checks_read on public.rj_apparatus_checks for select to authenticated using(public.is_member(department_id) and (public.rj_module(department_id,'inspections') or public.rj_module(department_id,'apparatus')));
create policy rj_checks_insert on public.rj_apparatus_checks for insert to authenticated with check(public.rj_apparatus_manage(department_id) and public.rj_module(department_id,'inspections'));
create policy rj_checks_update on public.rj_apparatus_checks for update to authenticated using(public.rj_apparatus_manage(department_id) and public.rj_module(department_id,'inspections')) with check(public.rj_apparatus_manage(department_id) and public.rj_module(department_id,'inspections'));
create policy rj_inspections_read on public.rj_apparatus_inspections for select to authenticated using(public.is_member(department_id) and public.rj_module(department_id,'inspections'));

create trigger rj_apparatus_audit after insert or update on public.rj_apparatus for each row execute function public.log_change();
create trigger rj_apparatus_checks_audit after insert or update on public.rj_apparatus_checks for each row execute function public.log_change();

-- Inspections preserve a snapshot of the checklist and cannot be overwritten by members.
create function public.rj_submit_apparatus_inspection(a uuid,answers jsonb,mi integer,hrs numeric,n text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 x public.rj_apparatus%rowtype;
 c record;
 v jsonb;
 s text;
 note text;
 snapshot jsonb:='[]'::jsonb;
 outcome text:='pass';
 cnt integer:=0;
 inspection_id uuid;
begin
 select * into x from public.rj_apparatus where id=a for update;
 if not found or not public.is_member(x.department_id) or not public.rj_module(x.department_id,'inspections') or x.status='Retired' then
  raise exception 'Inspection unavailable';
 end if;
 if jsonb_typeof(answers) is distinct from 'object' or length(coalesce(n,''))>4000 then raise exception 'Invalid inspection'; end if;
 for c in select id,label from public.rj_apparatus_checks where apparatus_id=a and active order by sort_order,id loop
  cnt:=cnt+1;
  v:=answers->c.id::text;
  s:=v->>'status';
  note:=trim(coalesce(v->>'note',''));
  if s is null or s not in ('pass','fail','na') or length(note)>1000 or (s in ('fail','na') and note='') then raise exception 'Complete every check; failures and N/A require notes'; end if;
  if s='fail' then outcome:='deficiency'; elsif s='na' and outcome='pass' then outcome:='incomplete'; end if;
  snapshot:=snapshot||jsonb_build_array(jsonb_build_object('id',c.id,'label',c.label,'status',s,'note',note));
 end loop;
 if cnt=0 or (select count(*) from jsonb_object_keys(answers))<>cnt then raise exception 'Checklist changed or empty; reload it'; end if;
 insert into public.rj_apparatus_inspections(department_id,apparatus_id,inspected_by,mileage,engine_hours,results,result,notes)
 values(x.department_id,a,auth.uid(),mi,hrs,snapshot,outcome,coalesce(n,'')) returning id into inspection_id;
 insert into public.audit_log(department_id,actor,action,detail) values(x.department_id,auth.uid(),'apparatus inspection submitted',jsonb_build_object('apparatus',a,'inspection',inspection_id,'result',outcome));
 return inspection_id;
end $$;
revoke all on function public.rj_submit_apparatus_inspection(uuid,jsonb,integer,numeric,text) from public,anon,authenticated;
grant execute on function public.rj_submit_apparatus_inspection(uuid,jsonb,integer,numeric,text) to authenticated;

-- Link an existing asset to one apparatus, without duplicating inventory.
alter table public.rj_issued_equipment add column apparatus_id uuid;
alter table public.rj_issued_equipment add constraint rj_asset_apparatus_fk foreign key(department_id,apparatus_id) references public.rj_apparatus(department_id,id);
alter table public.rj_issued_equipment add constraint rj_asset_one_assignment check(apparatus_id is null or user_id is null);
create function public.rj_link_apparatus_asset(e uuid,a uuid)
returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_issued_equipment%rowtype;
begin
 select * into x from public.rj_issued_equipment where id=e for update;
 if not found or not public.rj_apparatus_manage(x.department_id) or not public.rj_module(x.department_id,'inventory') then raise exception 'Not authorized'; end if;
 if a is not null and (x.user_id is not null or x.condition in ('Retired','Out of service','Needs repair') or not exists(select 1 from public.rj_apparatus t where t.id=a and t.department_id=x.department_id and t.status<>'Retired')) then raise exception 'Asset or apparatus unavailable'; end if;
 update public.rj_issued_equipment set apparatus_id=a where id=e;
end $$;
revoke all on function public.rj_link_apparatus_asset(uuid,uuid) from public,anon,authenticated;
grant execute on function public.rj_link_apparatus_asset(uuid,uuid) to authenticated;
commit;
