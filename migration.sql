begin;

create table public.rj_maintenance_orders (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null references public.departments(id),
 apparatus_id uuid,
 inspection_id uuid references public.rj_apparatus_inspections(id),
 check_id uuid,
 asset_id uuid references public.rj_issued_equipment(id),
 title text not null check(length(trim(title)) between 1 and 200),
 description text not null default '' check(length(description)<=4000),
 priority text not null default 'Normal' check(priority in ('Normal','High','Urgent')),
 status text not null default 'Open' check(status in ('Open','In progress','Awaiting parts','Resolved','Cancelled')),
 reported_by uuid not null references public.profiles(id),
 reported_at timestamptz not null default now(),
 due_on date,
 vendor text not null default '',
 cost numeric(12,2) check(cost>=0),
 resolution text not null default '',
 closed_by uuid references public.profiles(id),
 closed_at timestamptz,
 foreign key(department_id,apparatus_id) references public.rj_apparatus(department_id,id),
 check(apparatus_id is null or asset_id is null),
 unique(inspection_id,check_id)
);
create table public.rj_maintenance_plans (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null references public.departments(id),
 apparatus_id uuid not null,
 title text not null check(length(trim(title)) between 1 and 200),
 interval_days integer not null check(interval_days between 1 and 3650),
 next_due date not null,
 active boolean not null default true,
 foreign key(department_id,apparatus_id) references public.rj_apparatus(department_id,id)
);
create table public.rj_maintenance_service (
 id uuid primary key default gen_random_uuid(),
 plan_id uuid not null references public.rj_maintenance_plans(id),
 department_id uuid not null references public.departments(id),
 completed_on date not null,
 performed_by uuid not null references public.profiles(id),
 vendor text not null default '',
 cost numeric(12,2) check(cost>=0),
 notes text not null check(length(trim(notes)) between 1 and 4000),
 recorded_at timestamptz not null default now()
);
create function public.rj_maintenance_manage(d uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select public.rj_can(d,'equipment') and public.rj_module(d,'maintenance')
$$;
revoke all on function public.rj_maintenance_manage(uuid) from public,anon,authenticated;
grant execute on function public.rj_maintenance_manage(uuid) to authenticated;
alter table public.rj_maintenance_orders enable row level security;
alter table public.rj_maintenance_plans enable row level security;
alter table public.rj_maintenance_service enable row level security;
revoke all on public.rj_maintenance_orders,public.rj_maintenance_plans,public.rj_maintenance_service from public,anon,authenticated;
grant select on public.rj_maintenance_orders,public.rj_maintenance_plans,public.rj_maintenance_service to authenticated;
create policy rj_maintenance_orders_read on public.rj_maintenance_orders for select to authenticated using(public.is_member(department_id) and public.rj_module(department_id,'maintenance'));
create policy rj_maintenance_plans_read on public.rj_maintenance_plans for select to authenticated using(public.is_member(department_id) and public.rj_module(department_id,'maintenance'));
create policy rj_maintenance_service_read on public.rj_maintenance_service for select to authenticated using(public.is_member(department_id) and public.rj_module(department_id,'maintenance'));
grant insert(department_id,apparatus_id,title,interval_days,next_due),update(title,interval_days,next_due,active) on public.rj_maintenance_plans to authenticated;
create policy rj_maintenance_plans_insert on public.rj_maintenance_plans for insert to authenticated with check(public.rj_maintenance_manage(department_id));
create policy rj_maintenance_plans_update on public.rj_maintenance_plans for update to authenticated using(public.rj_maintenance_manage(department_id)) with check(public.rj_maintenance_manage(department_id));
create trigger rj_maintenance_plan_audit after insert or update on public.rj_maintenance_plans for each row execute function public.log_change();

-- Members can report a problem; only authorized officers manage the work order.
create function public.rj_report_maintenance(d uuid,a uuid,e uuid,t text,n text,p text)
returns uuid language plpgsql security definer set search_path='' as $$
declare x uuid;
begin
 if not public.is_member(d) or not public.rj_module(d,'maintenance') then raise exception 'Not authorized'; end if;
 if a is not null and not exists(select 1 from public.rj_apparatus where id=a and department_id=d and status<>'Retired') then raise exception 'Invalid apparatus'; end if;
 if e is not null and not exists(select 1 from public.rj_issued_equipment where id=e and department_id=d and condition<>'Retired') then raise exception 'Invalid equipment'; end if;
 insert into public.rj_maintenance_orders(department_id,apparatus_id,asset_id,title,description,priority,reported_by)
 values(d,a,e,trim(t),coalesce(n,''),p,auth.uid()) returning id into x;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'maintenance reported',jsonb_build_object('order',x));
 return x;
end $$;
create function public.rj_update_maintenance(w uuid,s text,p text,dt date,v text,c numeric,n text)
returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_maintenance_orders%rowtype;
begin
 select * into x from public.rj_maintenance_orders where id=w for update;
 if not found or not public.rj_maintenance_manage(x.department_id) then raise exception 'Not authorized'; end if;
 if x.status in ('Resolved','Cancelled') then raise exception 'Closed work orders are immutable; create a follow-up order'; end if;
 if s is null or s not in ('Open','In progress','Awaiting parts','Resolved','Cancelled') or (s in ('Resolved','Cancelled') and length(trim(coalesce(n,'')))=0) or length(coalesce(n,''))>4000 then raise exception 'Invalid status or missing closure notes'; end if;
 update public.rj_maintenance_orders set status=s,priority=p,due_on=dt,vendor=left(coalesce(v,''),200),cost=c,resolution=coalesce(n,''),closed_by=case when s in ('Resolved','Cancelled') then auth.uid() end,closed_at=case when s in ('Resolved','Cancelled') then now() end where id=w;
 insert into public.audit_log(department_id,actor,action,detail) values(x.department_id,auth.uid(),'maintenance updated',jsonb_build_object('order',w,'status',s,'previous_status',x.status,'priority',p,'cost',c));
end $$;
create function public.rj_complete_maintenance(p uuid,dt date,v text,c numeric,n text)
returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_maintenance_plans%rowtype;
begin
 select * into x from public.rj_maintenance_plans where id=p for update;
 if not found or not x.active or not public.rj_maintenance_manage(x.department_id) then raise exception 'Not authorized or inactive plan'; end if;
 if dt is null or dt>current_date or exists(select 1 from public.rj_maintenance_service where plan_id=p and completed_on>=dt) then raise exception 'Invalid or duplicate service date'; end if;
 insert into public.rj_maintenance_service(plan_id,department_id,completed_on,performed_by,vendor,cost,notes) values(p,x.department_id,dt,auth.uid(),left(coalesce(v,''),200),c,n);
 update public.rj_maintenance_plans set next_due=dt+x.interval_days where id=p;
 insert into public.audit_log(department_id,actor,action,detail) values(x.department_id,auth.uid(),'preventive maintenance recorded',jsonb_build_object('plan',p,'completed_on',dt,'cost',c));
end $$;
-- New failed inspection checks become work orders when maintenance is enabled.
create function public.rj_inspection_to_maintenance()
returns trigger language plpgsql security definer set search_path='' as $$
declare r jsonb;
begin
 if not public.rj_module(new.department_id,'maintenance') then return new; end if;
 for r in select value from jsonb_array_elements(new.results) loop
 if r->>'status'='fail' then
 insert into public.rj_maintenance_orders(department_id,apparatus_id,inspection_id,check_id,title,description,reported_by)
 values(new.department_id,new.apparatus_id,new.id,(r->>'id')::uuid,left(r->>'label',200),coalesce(r->>'note',''),new.inspected_by)
 on conflict(inspection_id,check_id) do nothing;
 end if;
 end loop;
 return new;
end $$;
create trigger rj_inspection_maintenance after insert on public.rj_apparatus_inspections for each row execute function public.rj_inspection_to_maintenance();
revoke all on function public.rj_inspection_to_maintenance() from public,anon,authenticated;
revoke all on function public.rj_report_maintenance(uuid,uuid,uuid,text,text,text),public.rj_update_maintenance(uuid,text,text,date,text,numeric,text),public.rj_complete_maintenance(uuid,date,text,numeric,text) from public,anon,authenticated;
grant execute on function public.rj_report_maintenance(uuid,uuid,uuid,text,text,text),public.rj_update_maintenance(uuid,text,text,date,text,numeric,text),public.rj_complete_maintenance(uuid,date,text,numeric,text) to authenticated;
commit;
