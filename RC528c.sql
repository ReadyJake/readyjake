-- ReadyJake RC528c: isolated station QR smoke test.
-- Apply after RC523-528.sql; existing attendance / push tables are untouched.
begin;
set local lock_timeout = '10s';

create table if not exists public.rj528c_station_tests (
  department_id uuid primary key references public.departments(id) on delete cascade,
  token uuid not null unique,
  expires_at timestamptz not null
);
alter table public.rj528c_station_tests enable row level security;
revoke all on public.rj528c_station_tests from public, anon, authenticated;

create or replace function public.rj528c_station_test(d uuid, a text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t timestamptz;
begin
  if public.rj518_admin(d) is distinct from true
     or public.rj_module(d,'calls') is distinct from true then
    raise exception 'Department administrator permission required' using errcode='42501';
  end if;
  if a = 'start' then
    if not exists(select 1 from public.rj_station_displays v
                  where v.department_id=d and not v.revoked) then
      raise exception 'Register a station display first';
    end if;
    insert into public.rj528c_station_tests(department_id,token,expires_at)
    values(d,gen_random_uuid(),clock_timestamp()+interval '5 minutes')
    on conflict(department_id) do update
      set token=excluded.token,expires_at=excluded.expires_at;
  elsif a = 'stop' then
    delete from public.rj528c_station_tests where department_id=d;
  elsif a is distinct from 'status' then
    raise exception 'Invalid station test action';
  end if;
  select x.expires_at into t from public.rj528c_station_tests x
    where x.department_id=d and x.expires_at>clock_timestamp();
  return jsonb_build_object('active',t is not null,'expires_at',t);
end $$;

-- Extend the existing board payload without altering any operational QR data.
create or replace function public.rj528c_station_board(s uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare b jsonb; t jsonb;
begin
  b:=public.rj_station_board_readiness(s);
  if b is null or jsonb_typeof(b) is distinct from 'object' then return null; end if;
  select jsonb_build_object('token',x.token,'expires_at',x.expires_at)
  into t
  from public.rj_station_displays v
  join public.departments d on d.id=v.department_id
  join public.rj528c_station_tests x on x.department_id=v.department_id
  where v.secret=s and not v.revoked and d.verified and d.archived_at is null
    and x.expires_at>now() and public.rj_module(d.id,'calls');
  return b||jsonb_build_object('station_test',t);
end $$;

-- The public scan endpoint exposes a boolean only; never records attendance.
create or replace function public.rj528c_station_test_check(t uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from public.rj528c_station_tests x
    join public.departments d on d.id=x.department_id
    where x.token=t and x.expires_at>now() and d.verified and d.archived_at is null
      and public.rj_module(d.id,'calls')
      and exists(select 1 from public.rj_station_displays v
                 where v.department_id=d.id and not v.revoked)
  );
$$;

revoke all on function public.rj528c_station_test(uuid,text),
 public.rj528c_station_board(uuid), public.rj528c_station_test_check(uuid)
 from public, anon, authenticated;
grant execute on function public.rj528c_station_test(uuid,text) to authenticated;
grant execute on function public.rj528c_station_board(uuid),
 public.rj528c_station_test_check(uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;
