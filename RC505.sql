begin;
create table if not exists public.rj_readiness_alerts (
 apparatus_id uuid not null references public.rj_apparatus(id) on delete cascade,
 kind text not null check(kind in ('chains','water','equipment','restricted')),
 note text not null default '' check(length(note)<=500),
 changed_by uuid not null,
 changed_at timestamptz not null default now(),
 primary key(apparatus_id,kind)
);
alter table public.rj_readiness_alerts enable row level security;
revoke all on public.rj_readiness_alerts from public,anon,authenticated;
create or replace function public.rj_readiness_feed_internal(d uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(z order by z->>'unit',z->>'kind'),'[]'::jsonb) from (
 select jsonb_build_object('apparatus_id',a.id,'unit',a.unit_number,'name',a.name,'kind',r.kind,'note',r.note,'changed_at',r.changed_at) z
 from public.rj_apparatus a join public.rj_readiness_alerts r on r.apparatus_id=a.id
 where a.department_id=d and a.status<>'Retired' and public.rj_module(d,'apparatus')
 union all
 select jsonb_build_object('apparatus_id',a.id,'unit',a.unit_number,'name',a.name,'kind','out_of_service','note','')
 from public.rj_apparatus a where a.department_id=d and a.status='Out of service' and public.rj_module(d,'apparatus')
 ) q;
$$;
create or replace function public.rj_readiness_feed(d uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or public.is_member(d) is distinct from true or not exists(select 1 from public.departments where id=d and verified and archived_at is null) then raise exception 'Not authorized'; end if;
 return public.rj_readiness_feed_internal(d);
end $$;
create or replace function public.rj_readiness_set(d uuid,a uuid,k text,enabled boolean,n text default '') returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.is_member(d) is distinct from true or public.rj_can(d,'equipment') is distinct from true or public.rj_module(d,'apparatus') is distinct from true or not exists(select 1 from public.departments where id=d and verified and archived_at is null) then raise exception 'Not authorized'; end if;
 if k is null or k not in ('chains','water','equipment','restricted') or enabled is null or length(coalesce(n,''))>500 then raise exception 'Invalid alert'; end if;
 perform 1 from public.rj_apparatus where id=a and department_id=d and status<>'Retired' for update;
 if not found then raise exception 'Apparatus unavailable'; end if;
 if enabled then
  insert into public.rj_readiness_alerts(apparatus_id,kind,note,changed_by,changed_at) values(a,k,trim(coalesce(n,'')),auth.uid(),now())
  on conflict(apparatus_id,kind) do update set note=excluded.note,changed_by=excluded.changed_by,changed_at=excluded.changed_at;
 else
  delete from public.rj_readiness_alerts where apparatus_id=a and kind=k;
 end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'apparatus readiness alert changed',jsonb_build_object('apparatus',a,'kind',k,'enabled',enabled,'note',coalesce(n,'')));
end $$;
create or replace function public.rj_station_board_readiness(s uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare b jsonb; d uuid;
begin
 b:=public.rj_station_board_auto(s);
 if b is null or jsonb_typeof(b) is distinct from 'object' then return null; end if;
 select department_id into d from public.rj_station_displays where secret=s and not revoked;
 if not found then return null; end if;
 return b||jsonb_build_object('readiness_alerts',public.rj_readiness_feed_internal(d));
end $$;
revoke all on function public.rj_readiness_feed_internal(uuid),public.rj_readiness_feed(uuid),public.rj_readiness_set(uuid,uuid,text,boolean,text),public.rj_station_board_readiness(uuid) from public,anon,authenticated;
grant execute on function public.rj_readiness_feed(uuid),public.rj_readiness_set(uuid,uuid,text,boolean,text) to authenticated;
grant execute on function public.rj_station_board_readiness(uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;
