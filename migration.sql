begin;
create table public.rj_stock (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null references public.departments(id),
 item text not null check(length(trim(item)) between 1 and 150),
 kind text not null check(kind in ('stock','consumable')),
 size text not null default '', model text not null default '',
 location text not null default '', unit text not null default 'each',
 vendor text not null default '', batch text not null default '',
 expires_on date,
 on_hand integer not null default 0 check(on_hand between 0 and 1000000),
 on_order integer not null default 0 check(on_order between 0 and 1000000),
 minimum integer not null default 0 check(minimum between 0 and 1000000),
 target integer not null default 0 check(target between minimum and 1000000),
 unit_cost numeric(12,2) check(unit_cost>=0),
 archived boolean not null default false
);
create table public.rj_stock_movements (
 id bigint generated always as identity primary key,
 stock_id uuid not null references public.rj_stock(id),
 department_id uuid not null references public.departments(id),
 actor uuid not null references public.profiles(id),
 kind text not null check(kind in ('receive','issue','return','adjust','order','cancel_order','receive_order')),
 quantity integer not null check(quantity between 0 and 1000000),
 hand_after integer not null, order_after integer not null,
 note text not null default '', created_at timestamptz not null default now()
);
alter table public.rj_stock enable row level security;
alter table public.rj_stock_movements enable row level security;
revoke all on public.rj_stock,public.rj_stock_movements from public,anon,authenticated;
grant select on public.rj_stock,public.rj_stock_movements to authenticated;
grant insert(department_id,item,kind,size,model,location,unit,vendor,batch,expires_on,minimum,target,unit_cost), update(item,kind,size,model,location,unit,vendor,batch,expires_on,minimum,target,unit_cost,archived) on public.rj_stock to authenticated;
create policy rj_stock_read on public.rj_stock for select to authenticated using(public.rj_can(department_id,'equipment') and public.rj_module(department_id,'inventory'));
create policy rj_stock_insert on public.rj_stock for insert to authenticated with check(public.rj_can(department_id,'equipment') and public.rj_module(department_id,'inventory'));
create policy rj_stock_update on public.rj_stock for update to authenticated using(public.rj_can(department_id,'equipment') and public.rj_module(department_id,'inventory')) with check(public.rj_can(department_id,'equipment') and public.rj_module(department_id,'inventory'));
create policy rj_stock_history_read on public.rj_stock_movements for select to authenticated using(public.rj_can(department_id,'equipment') and public.rj_module(department_id,'inventory'));
create trigger rj_stock_audit after insert or update on public.rj_stock for each row execute function public.log_change();
create function public.rj_stock_move(s uuid,k text,q integer,n text)
returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_stock%rowtype; h integer; o integer;
begin
 select * into x from public.rj_stock where id=s for update;
 if not found or x.archived or not public.rj_can(x.department_id,'equipment') or not public.rj_module(x.department_id,'inventory') then raise exception 'Not authorized or archived stock'; end if;
 if q is null or q<0 or (q=0 and k<>'adjust') or q>1000000 or k is null or k not in ('receive','issue','return','adjust','order','cancel_order','receive_order') then raise exception 'Invalid movement'; end if;
 if k='adjust' and length(trim(coalesce(n,'')))=0 then raise exception 'Adjustment reason required'; end if;
 h:=x.on_hand; o:=x.on_order;
 case k
 when 'receive' then h:=h+q;
 when 'issue' then h:=h-q;
 when 'return' then h:=h+q;
 when 'adjust' then h:=q;
 when 'order' then o:=o+q;
 when 'cancel_order' then o:=o-q;
 when 'receive_order' then h:=h+q; o:=o-q;
 end case;
 if h<0 or o<0 or h>1000000 or o>1000000 then raise exception 'Movement exceeds available quantity or allowed limit'; end if;
 update public.rj_stock set on_hand=h,on_order=o where id=s;
 insert into public.rj_stock_movements(stock_id,department_id,actor,kind,quantity,hand_after,order_after,note) values(s,x.department_id,auth.uid(),k,q,h,o,left(coalesce(n,''),1000));
end $$;
revoke all on function public.rj_stock_move(uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.rj_stock_move(uuid,text,integer,text) to authenticated;
commit;
