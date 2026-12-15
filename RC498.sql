-- ReadyJake RC498. Apply as a single transaction in Supabase SQL Editor.
begin;
create table if not exists public.rj_burn_permits (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null,
 permit_number text not null check (length(btrim(permit_number)) between 1 and 100),
 holder text not null check (length(btrim(holder)) between 1 and 200),
 location text not null check (length(btrim(location)) between 1 and 500),
 issued_by text not null check (length(btrim(issued_by)) between 1 and 200),
 starts_on date not null,
 ends_on date not null check (ends_on >= starts_on),
 status text not null default 'issued' check (status in ('issued','revoked','closed')),
 conditions text not null default '' check (length(conditions)<=4000),
 created_at timestamptz not null default now(),
 created_by uuid not null default auth.uid(),
 unique(department_id,permit_number)
);
create index if not exists rj_burn_permits_range_idx on public.rj_burn_permits(department_id,starts_on,ends_on);
alter table public.rj_burn_permits enable row level security;
create or replace function public.rj_permit_access(d uuid, write_access boolean)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.memberships m where m.department_id=d and m.user_id=auth.uid() and m.status='active' and (not write_access or m.role='admin' or exists(select 1 from public.rj_officer_permissions p where p.department_id=d and p.user_id=auth.uid() and p.permission='events')));
$$;
revoke all on function public.rj_permit_access(uuid,boolean) from public;
grant execute on function public.rj_permit_access(uuid,boolean) to authenticated;
drop policy if exists rj_permit_read on public.rj_burn_permits;
create policy rj_permit_read on public.rj_burn_permits for select to authenticated using(public.rj_permit_access(department_id,false));
drop policy if exists rj_permit_insert on public.rj_burn_permits;
create policy rj_permit_insert on public.rj_burn_permits for insert to authenticated with check(public.rj_permit_access(department_id,true) and created_by=auth.uid());
drop policy if exists rj_permit_update on public.rj_burn_permits;
create policy rj_permit_update on public.rj_burn_permits for update to authenticated using(public.rj_permit_access(department_id,true)) with check(public.rj_permit_access(department_id,true));
revoke all on public.rj_burn_permits from anon, authenticated;
grant select,insert on public.rj_burn_permits to authenticated;
grant update(permit_number,holder,location,issued_by,starts_on,ends_on,status,conditions) on public.rj_burn_permits to authenticated;
-- Automatic pending submissions from actual dispatch evidence. Never auto-verify.
-- Existing denied/pending/verified records are preserved; unknown duration remains null.
create or replace function public.rj_sync_radio_attendance(c uuid)
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare
 d uuid; report jsonb; r record; ident text; pattern text; line text; assignment text; n integer:=0; inserted integer; has_dept boolean;
begin
 if auth.uid() is null then raise exception 'Sign-in required'; end if;
 select department_id into d from public.rj_calls where id=c and not coalesce(cancelled,false);
 if d is null then return 0; end if;
 if not exists(select 1 from public.memberships m where m.department_id=d and m.user_id=auth.uid() and m.status='active' and (m.role='admin' or exists(select 1 from public.rj_officer_permissions p where p.department_id=d and p.user_id=auth.uid() and p.permission='attendance'))) then raise exception 'Attendance permission required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(c::text,498));
 select to_jsonb(public.rj_dispatch_details(c)) into report;
 if report is null or report->>'narrative' is null then return 0; end if;
 select exists(select 1 from information_schema.columns where table_schema='public' and table_name='rj_call_submissions' and column_name='department_id') into has_dept;
 for r in select m.user_id,m.radio_id from public.memberships m where m.department_id=d and m.status='active' and m.radio_id is not null loop
  ident:=regexp_replace(upper(btrim(r.radio_id::text)),'[[:space:]-]+','','g');
  if ident !~ '^[A-Z]+[0-9]+$' then continue; end if;
  -- Ambiguous IDs must be resolved in the roster, not automatically assigned.
  if (select count(*) from public.memberships m where m.department_id=d and m.status='active' and regexp_replace(upper(btrim(m.radio_id::text)),'[[:space:]-]+','','g')=ident)<>1 then continue; end if;
  if exists(select 1 from public.rj_call_attendance a where a.call_id=c and a.user_id=r.user_id) or exists(select 1 from public.rj_call_submissions s where s.call_id=c and s.user_id=r.user_id) then continue; end if;
  pattern:='(^|[^A-Z0-9])'||substring(ident from '^[A-Z]+')||'[[:space:]-]*'||substring(ident from '[0-9]+$')||'([^A-Z0-9]|$)';
  assignment:=null;
  for line in select regexp_split_to_table(report->>'narrative',E'\\r?\\n') loop
   if upper(line) !~ pattern then continue; end if;
   if line ~* '(not responding|unable|cancel|requested|needed|no response|did not|will be|en route|responding)' then continue; end if;
   if line ~* '(on scene|arrived on scene)' then assignment:='Scene'; exit;
   elsif line ~* '(stag(e|ed|ing)|standby|standing by|coverage)' and line ~* '(station|quarters)' then assignment:='Station';
   elsif assignment is null and line ~* '(stag(e|ed|ing)|standby|standing by)' then assignment:='Standby'; end if;
  end loop;
  if assignment is null then continue; end if;
  if has_dept then
   execute format('insert into public.rj_call_submissions(call_id,user_id,department_id,assignment,minutes,status) values ($1,$2,$3,%L,null,%L) on conflict do nothing',assignment,'pending') using c,r.user_id,d;
  else
   execute format('insert into public.rj_call_submissions(call_id,user_id,assignment,minutes,status) values ($1,$2,%L,null,%L) on conflict do nothing',assignment,'pending') using c,r.user_id;
  end if;
  get diagnostics inserted=row_count; n:=n+inserted;
 end loop;
 return n;
end; $$;
revoke all on function public.rj_sync_radio_attendance(uuid) from public;
grant execute on function public.rj_sync_radio_attendance(uuid) to authenticated;
commit;
