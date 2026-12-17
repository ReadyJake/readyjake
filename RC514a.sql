-- RC514a: temporary, single-account beta certification self-verification.
-- No records are automatically verified by this migration.
begin;

create or replace function public.rj514a_self_cert_review(d uuid)
returns boolean
language sql stable security definer
set search_path=''
as $$
 select coalesce(auth.uid()='19343d32-832d-4fba-b734-3e61e9e3cb7f'::uuid,false)
 and exists(
  select 1 from public.memberships m
  where m.department_id=d and m.user_id=auth.uid() and m.status='active'
 )
 and exists(
  select 1 from public.departments t
  where t.id=d and t.verified and t.archived_at is null
 )
 and coalesce(public.rj_can(d,'qualifications'),false)
 and coalesce(public.rj_module(d,'personnel'),false)
$$;
revoke all on function public.rj514a_self_cert_review(uuid) from public,anon,authenticated;
grant execute on function public.rj514a_self_cert_review(uuid) to authenticated;

create or replace function public.rj_review_qualification(q uuid, approve boolean, n text)
returns void
language plpgsql security definer
set search_path=''
as $$
declare
 x public.rj_qualifications%rowtype;
 actor uuid:=auth.uid();
 own_review boolean;
begin
 if actor is null or approve is null then
  raise exception 'Not authorized to review';
 end if;

 select * into x from public.rj_qualifications
 where id=q for update;

 if not found
 or x.status is distinct from 'pending'
 or not coalesce(public.rj_can(x.department_id,'qualifications'),false)
 or not coalesce(public.rj_module(x.department_id,'personnel'),false)
 then
  raise exception 'Not authorized to review';
 end if;

 own_review:=x.user_id=actor;

 if own_review then
  if not approve
  or not public.rj514a_self_cert_review(x.department_id)
  then
   raise exception 'Another authorized reviewer must review this certification';
  end if;
  if nullif(trim(coalesce(n,'')),'') is null then
   raise exception 'A beta self-verification review note is required';
  end if;
 end if;

 update public.rj_qualifications
 set status=case when approve then 'verified' else 'denied' end,
 reviewed_by=actor,
 reviewed_at=now(),
 review_note=left(
   case when own_review then 'Beta self-verification: ' else '' end
   || coalesce(n,''),1000
 )
 where id=q;

 insert into public.audit_log(department_id,actor,action,detail)
 values(
  x.department_id,actor,'qualification reviewed',
  jsonb_build_object('record',q,'approved',approve,'self_review',own_review)
 );
end $$;
revoke all on function public.rj_review_qualification(uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.rj_review_qualification(uuid,boolean,text) to authenticated;

notify pgrst,'reload schema';
commit;
