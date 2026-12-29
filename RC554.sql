-- RC554 — compact member-visible staffing indicator.
-- Requires RC552 and RC553; no changes to existing availability or officer permissions.
begin;
create or replace function public.rj554_snapshot(d uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare snap jsonb; target integer;
begin
 perform public.rj552_check(d);
 snap:=public.rj552_snapshot(d);
 select t.personnel into target from public.rj553_targets t
 where t.department_id=d and t.kind='general';
 -- Active members can see the general staffing target only; no extra
 -- access to individual qualifications, incident history or officer analytics.
 return snap||jsonb_build_object('general_target',target);
end $$;
revoke all on function public.rj554_snapshot(uuid) from public,anon,authenticated;
grant execute on function public.rj554_snapshot(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
select 'RC554 compact staffing indicator installed' as status;
