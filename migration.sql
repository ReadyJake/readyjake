begin;
create table public.rj_qualifications (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null,
 user_id uuid not null,
 category text not null check(category in ('Fire','EMS','Rescue','Driver/Operator','Instructor','Other')),
 title text not null check(length(trim(title)) between 1 and 150),
 issuer text not null check(length(trim(issuer)) between 1 and 150),
 credential_number text not null default '' check(length(credential_number)<=150),
 earned_on date check(earned_on<=current_date),
 expiry_kind text not null check(expiry_kind in ('date','none','unknown')),
 expires_on date,
 notes text not null default '' check(length(notes)<=4000),
 status text not null default 'pending' check(status in ('pending','verified','denied')),
 entered_by uuid not null references public.profiles(id),
 entered_at timestamptz not null default now(),
 reviewed_by uuid references public.profiles(id),
 reviewed_at timestamptz,
 review_note text not null default '',
 foreign key(department_id,user_id) references public.memberships(department_id,user_id),
 check((expiry_kind='date')=(expires_on is not null)),
 check(expires_on is null or earned_on is null or expires_on>=earned_on)
);
alter table public.rj_qualifications enable row level security;
revoke all on public.rj_qualifications from public,anon,authenticated;
grant select on public.rj_qualifications to authenticated;
create policy rj_qualification_read on public.rj_qualifications
for select to authenticated using(user_id=auth.uid() or
 (public.is_admin(department_id) and public.rj_module(department_id,'personnel')));
create function public.rj_submit_qualification(
 d uuid,u uuid,c text,t text,i text,num text,earned date,k text,expiry date,n text
) returns uuid language plpgsql security definer set search_path='' as $$
declare q uuid;
begin
 if auth.uid() is null or not public.is_member(d)
 or not public.rj_module(d,'personnel')
 or (u is distinct from auth.uid() and not public.is_admin(d))
 or not exists(select 1 from public.memberships where department_id=d and user_id=u and status='active')
 then raise exception 'Not authorized'; end if;
 insert into public.rj_qualifications(department_id,user_id,category,title,issuer,credential_number,earned_on,expiry_kind,expires_on,notes,entered_by)
 values(d,u,c,trim(t),trim(i),coalesce(trim(num),''),earned,k,expiry,coalesce(n,''),auth.uid()) returning id into q;
 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'qualification submitted',jsonb_build_object('record',q,'member',u));
 return q;
end $$;
create function public.rj_review_qualification(q uuid,approve boolean,n text)
returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_qualifications%rowtype;
begin
 select * into x from public.rj_qualifications where id=q for update;
 if not found or approve is null or x.status<>'pending'
 or x.user_id=auth.uid() or not public.is_admin(x.department_id)
 or not public.rj_module(x.department_id,'personnel')
 then raise exception 'Not authorized to review'; end if;
 update public.rj_qualifications set status=case when approve then 'verified' else 'denied' end,
 reviewed_by=auth.uid(),reviewed_at=now(),review_note=left(coalesce(n,''),1000) where id=q;
 insert into public.audit_log(department_id,actor,action,detail)
 values(x.department_id,auth.uid(),'qualification reviewed',jsonb_build_object('record',q,'approved',approve));
end $$;
revoke all on function public.rj_submit_qualification(uuid,uuid,text,text,text,text,date,text,date,text),public.rj_review_qualification(uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.rj_submit_qualification(uuid,uuid,text,text,text,text,date,text,date,text),public.rj_review_qualification(uuid,boolean,text) to authenticated;
commit;
