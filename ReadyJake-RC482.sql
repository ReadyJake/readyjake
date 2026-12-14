begin;
-- Run after RC469 and RC474. Existing station RPC must be installed.
do $$ begin
 if to_regprocedure('public.rj_station_publish(uuid,uuid)') is null then raise exception 'Install existing station publish RPC first'; end if;
end $$;
create table if not exists public.rj_listener_health (
 department_id uuid primary key references public.departments(id) on delete cascade,
 checked_at timestamptz not null default now(),
 imported integer not null default 0, duplicates integer not null default 0,
 errors integer not null default 0, qr_errors integer not null default 0
);
alter table public.rj_listener_health enable row level security;
revoke all on public.rj_listener_health from public,anon,authenticated;
create or replace function public.rj_listener_import(d uuid,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; q text:='not requested';
begin
 if auth.uid() is null or public.rj_call_manage(d) is distinct from true then raise exception 'Not authorized'; end if;
 r:=public.rj_dispatch_import(d,p);
 -- Only newly created incidents whose completed report is recent; never re-open historical or duplicate calls.
 if r->>'status'='created' and (p->>'ended_at')::timestamptz between now()-interval '6 hours' and now() then
  begin
   perform public.rj_station_publish(d,(r->>'call_id')::uuid);
   q:='published';
  exception when others then q:='failed'; end;
 end if;
 return r||jsonb_build_object('qr',q);
end $$;
create or replace function public.rj_listener_heartbeat(d uuid,i integer,b integer,e integer,q integer)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.rj_call_manage(d) is distinct from true then raise exception 'Not authorized'; end if;
 if least(i,b,e,q)<0 or greatest(i,b,e,q)>2000 or i is null or b is null or e is null or q is null then raise exception 'Invalid counts'; end if;
 insert into public.rj_listener_health(department_id,checked_at,imported,duplicates,errors,qr_errors) values(d,now(),i,b,e,q)
 on conflict(department_id) do update set checked_at=excluded.checked_at,imported=excluded.imported,duplicates=excluded.duplicates,errors=excluded.errors,qr_errors=excluded.qr_errors;
end $$;
create or replace function public.rj_listener_overview() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or public.rj_is_founder() is distinct from true then raise exception 'Founder required'; end if;
 return coalesce((select jsonb_agg(to_jsonb(h)||jsonb_build_object('department',d.name) order by h.checked_at desc) from public.rj_listener_health h join public.departments d on d.id=h.department_id),'[]'::jsonb);
end $$;
revoke all on function public.rj_listener_import(uuid,jsonb),public.rj_listener_heartbeat(uuid,integer,integer,integer,integer),public.rj_listener_overview() from public,anon,authenticated;
grant execute on function public.rj_listener_import(uuid,jsonb),public.rj_listener_heartbeat(uuid,integer,integer,integer,integer),public.rj_listener_overview() to authenticated;
commit;
