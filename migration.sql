begin;
create table public.rj_manual_training (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null references public.departments(id),
 user_id uuid not null references public.profiles(id),
 title text not null check(length(trim(title)) between 1 and 150),
 provider text not null check(length(trim(provider)) between 1 and 150),
 completed_on date not null check(completed_on <= current_date),
 minutes integer not null check(minutes between 1 and 1440),
 description text not null default '' check(length(description)<=4000),
 source text not null check(source in ('member','historical')),
 status text not null default 'pending' check(status in ('pending','verified','denied')),
 entered_by uuid not null references public.profiles(id),
 entered_at timestamptz not null default now(),
 reviewed_by uuid references public.profiles(id),
 reviewed_at timestamptz,
 review_note text not null default '',
 foreign key(department_id,user_id) references public.memberships(department_id,user_id)
);
create unique index rj_manual_training_unique on public.rj_manual_training
(user_id,lower(trim(title)),lower(trim(provider)),completed_on,minutes);
alter table public.rj_manual_training enable row level security;
revoke all on public.rj_manual_training from public,anon,authenticated;
grant select on public.rj_manual_training to authenticated;
create policy rj_manual_read on public.rj_manual_training for select to authenticated
using(user_id=auth.uid() or (public.is_admin(department_id) and public.rj_module(department_id,'training_records')));
create function public.rj_enter_manual(d uuid, people uuid[], t text, p text, dt date, m integer, notes text, historical boolean)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid; s text;
begin
 if auth.uid() is null or historical is null or not public.is_member(d)
 or not public.rj_module(d,'training_records') or coalesce(cardinality(people),0) not between 1 and 250
 or (historical and not public.is_admin(d))
 or (not historical and (cardinality(people)<>1 or people[1] is distinct from auth.uid())) then
 raise exception 'Not authorized'; end if;
 foreach u in array people loop
 if not exists(select 1 from public.memberships where department_id=d and user_id=u and status='active') then
 raise exception 'Attendee is not an active member'; end if;
 s:=case when historical and u<>auth.uid() then 'verified' else 'pending' end;
 insert into public.rj_manual_training(department_id,user_id,title,provider,completed_on,minutes,description,source,status,entered_by,reviewed_by,reviewed_at)
 values(d,u,trim(t),trim(p),dt,m,coalesce(notes,''),case when historical then 'historical' else 'member' end,s,auth.uid(),case when s='verified' then auth.uid() end,case when s='verified' then now() end);
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'manual training entered',jsonb_build_object('member',u,'status',s,'date',dt));
 end loop;
end $$;
create function public.rj_review_manual(x uuid, decision boolean, note text)
returns void language plpgsql security definer set search_path='' as $$
declare r public.rj_manual_training%rowtype;
begin
 select * into r from public.rj_manual_training where id=x for update;
 if not found or decision is null or r.status<>'pending' or r.user_id=auth.uid() or not public.is_admin(r.department_id) or not public.rj_module(r.department_id,'training_records') then raise exception 'Not authorized to review'; end if;
 update public.rj_manual_training set status=case when decision then 'verified' else 'denied' end,reviewed_by=auth.uid(),reviewed_at=now(),review_note=left(coalesce(note,''),1000) where id=x;
 insert into public.audit_log(department_id,actor,action,detail) values(r.department_id,auth.uid(),'manual training reviewed',jsonb_build_object('record',x,'approved',decision));
end $$;
revoke all on function public.rj_enter_manual(uuid,uuid[],text,text,date,integer,text,boolean), public.rj_review_manual(uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.rj_enter_manual(uuid,uuid[],text,text,date,integer,text,boolean), public.rj_review_manual(uuid,boolean,text) to authenticated;
commit;
