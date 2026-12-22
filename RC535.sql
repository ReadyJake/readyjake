-- RC535: enrich the existing officer readiness report with verified training
-- hours by source and apparatus authorizations. No attendance or qualification
-- records are modified; prior readiness RPC and its access rules remain intact.
begin;
set local lock_timeout='10s';

create or replace function public.rj535_readiness(d uuid)
returns jsonb language plpgsql stable security definer
set search_path='' set timezone='UTC' as $$
declare
 base jsonb;
 enhanced jsonb;
 tr boolean;
 hosted boolean;
 aq boolean;
 today date:=current_date;
 year_start timestamptz:=date_trunc('year',now());
begin
 -- The original report enforces active membership, verified department, module
 -- access, and officer permission. Retain all of its calculated fields.
 base:=public.rj514_readiness(d);
 tr:=coalesce((base->>'training')::boolean,false);
 hosted:=tr and coalesce(public.rj_module(d,'training_calendar'),false);
 aq:=coalesce((base->>'qualifications')::boolean,false)
     and coalesce(public.rj_module(d,'apparatus'),false);
 with members as (
  select m as row, (m->>'user_id')::uuid as uid, ord
  from jsonb_array_elements(coalesce(base->'members','[]'::jsonb)) with ordinality as j(m,ord)
 ), hosted_credit as (
  select r.user_id,coalesce(sum(r.minutes),0) as minutes
  from public.rj_training_records r
  join public.rj_training_events t on t.id=r.event_id
  join members m on m.uid=r.user_id
  where hosted and t.department_id=d and not t.cancelled
    and t.starts_at between year_start and now()
  group by r.user_id
 ), manual_credit as (
  select r.user_id,coalesce(sum(r.minutes),0) as minutes
  from public.rj_manual_training r join members m on m.uid=r.user_id
  where tr and r.department_id=d and r.status='verified'
    and r.completed_on between year_start::date and today
  group by r.user_id
 ), units as (
  select q.user_id,a.id,a.unit_number,a.name,a.status as service_status,
    q.status,q.scope,q.expires_on,
    case when q.status='qualified' and q.expires_on<today then 'expired'
         else q.status end as effective_status
  from public.rj_apparatus_qualifications q
  join public.rj_apparatus a on a.id=q.apparatus_id and a.department_id=d
  join members m on m.uid=q.user_id
  where aq and q.department_id=d and a.status is distinct from 'Retired'
    and public.rj528y_access(d,q.user_id)
 ), apparatus as (
  select user_id,
   count(*) filter(where effective_status='qualified') qualified,
   count(*) filter(where effective_status='expired') expired,
   count(*) filter(where effective_status='qualified' and expires_on between today and today+90) expiring,
   count(*) filter(where effective_status='training') training,
   count(*) filter(where effective_status='revoked') revoked,
   jsonb_agg(jsonb_build_object('id',id,'unit_number',unit_number,'name',name,
       'service_status',service_status,'status',effective_status,
       'scope',scope,'expires_on',expires_on) order by unit_number,name,id) items
  from units group by user_id
 )
 select coalesce(jsonb_agg(
   m.row
   || case when tr and jsonb_typeof(m.row->'training')='object'
       then jsonb_build_object('training', (m.row->'training') ||
         jsonb_build_object('hosted_minutes',coalesce(h.minutes,0),
                            'manual_minutes',coalesce(c.minutes,0)))
       else '{}'::jsonb end
   || case when aq and public.rj528y_access(d,m.uid)
       then jsonb_build_object('apparatus_qualifications',
         jsonb_build_object('qualified',coalesce(a.qualified,0),
                            'expired',coalesce(a.expired,0),
                            'expiring',coalesce(a.expiring,0),
                            'training',coalesce(a.training,0),
                            'revoked',coalesce(a.revoked,0),
                            'items',coalesce(a.items,'[]'::jsonb)))
       else '{}'::jsonb end
   order by m.ord),'[]'::jsonb)
 into enhanced
 from members m
 left join hosted_credit h on h.user_id=m.uid
 left join manual_credit c on c.user_id=m.uid
 left join apparatus a on a.user_id=m.uid;
 return jsonb_set(base,'{members}',enhanced,true);
end $$;

revoke all on function public.rj535_readiness(uuid) from public,anon,authenticated;
grant execute on function public.rj535_readiness(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
select 'RC535 installed' as status;
