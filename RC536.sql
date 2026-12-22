-- RC536: Member Quick Look and CSV count both attendance ledgers.
-- Requires RC502 and the current RC535 release. No records are modified.
begin;
set local lock_timeout='10s';
create or replace function public.rj536_quicklook(d uuid,u uuid,from_day date,to_day date)
returns jsonb language plpgsql stable security definer
set search_path='' set timezone='UTC' as $$
declare
 base jsonb;
 summary jsonb;
 a timestamptz;
 b timestamptz;
 sessions_ok boolean;
 calendar_ok boolean;
begin
 -- Original RPC validates active membership, department, authorization and date range.
 base:=public.rj_member_quicklook(d,u,from_day,to_day);
 if not (u=auth.uid() or coalesce(public.is_admin(d),false) or coalesce(public.rj_can(d,'attendance'),false)) then
  return base;
 end if;
 sessions_ok:=coalesce(public.rj_module(d,'attendance'),false);
 calendar_ok:=coalesce(public.rj_module(d,'training_calendar'),false);
 if not (sessions_ok or calendar_ok) then return base; end if;
 a:=from_day::timestamp at time zone 'UTC';
 b:=(to_day+1)::timestamp at time zone 'UTC';
 -- Same department-wide event scope as Officer Readiness. Use EXISTS so each
 -- event counts at most once even if multiple attendance rows exist.
 with sessions as (
  select lower(s.kind::text) kind,
   exists(select 1 from public.rj_session_attendance r where r.session_id=s.id and r.user_id=u) attended
  from public.rj_sessions s
  where sessions_ok and s.department_id=d and not s.cancelled
   and s.starts_at>=a and s.starts_at<b and s.starts_at<=now()
   and lower(s.kind::text) in ('meeting','work')
  union all
  select case when lower(e.category::text)='department meeting' then 'meeting' else 'work' end,
   exists(select 1 from public.rj_calendar_attendance r where r.event_id=e.id and r.user_id=u)
  from public.rj_calendar_events e
  where calendar_ok and e.department_id=d and not e.cancelled
   and e.attendance_enabled and e.audience='all'
   and e.starts_at>=a and e.starts_at<b and e.starts_at<=now()
   and lower(e.category::text) in ('department meeting','work session')
 )
 select jsonb_build_object(
  'meeting_total',count(*) filter(where kind='meeting'),
  'meeting_attended',count(*) filter(where kind='meeting' and attended),
  'work_total',count(*) filter(where kind='work'),
  'work_attended',count(*) filter(where kind='work' and attended)
 ) into summary from sessions;
 return jsonb_set(base,'{sessions}',summary,true);
end $$;
revoke all on function public.rj536_quicklook(uuid,uuid,date,date) from public,anon,authenticated;
grant execute on function public.rj536_quicklook(uuid,uuid,date,date) to authenticated;
notify pgrst,'reload schema';
commit;
select 'RC536 installed' as status;
