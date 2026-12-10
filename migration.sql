begin;
alter table public.departments add column archived_at timestamptz;

create or replace function public.rj_module(d uuid,k text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.modules m join public.departments t on t.id=m.department_id where m.department_id=d and m.module=k and m.enabled and t.verified and t.archived_at is null)
$$;

create function public.rj_leave_department(d uuid) returns void
language plpgsql security definer set search_path='' as $$
declare x public.memberships%rowtype;
begin
 perform 1 from public.departments where id=d and verified and archived_at is null for update;
 if not found then raise exception 'Department unavailable'; end if;
 select * into x from public.memberships where department_id=d and user_id=auth.uid() for update;
 if not found or x.status not in ('active','pending') then raise exception 'Membership unavailable'; end if;
 if x.status='active' and x.role='admin' and not exists(select 1 from public.memberships where department_id=d and user_id<>auth.uid() and status='active' and role='admin') then raise exception 'Appoint another department administrator before leaving'; end if;
 update public.memberships set status='revoked',role='member' where department_id=d and user_id=auth.uid();
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'member voluntarily left',jsonb_build_object('user',auth.uid()));
end $$;

create or replace function public.request_membership(d uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 perform 1 from public.departments where id=d and verified and archived_at is null for update;
 if not found then raise exception 'Department unavailable'; end if;
 insert into public.memberships(department_id,user_id) values(d,auth.uid()) on conflict(department_id,user_id) do update set status='pending',role='member',rank_id=null where memberships.status='revoked';
end $$;

create or replace function public.set_membership(d uuid,u uuid,s text,r text,rank uuid default null) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.departments where id=d and verified and archived_at is null for update;
 if not found or not public.is_admin(d) or u=auth.uid() or s is null or s not in ('active','denied','revoked','pending') or r is null or r not in ('member','admin') then raise exception 'Not authorized'; end if;
 if s<>'active' then r:='member'; end if;
 update public.memberships set status=s,role=r,rank_id=rank where department_id=d and user_id=u;
 if not found then raise exception 'Membership not found'; end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'membership changed',jsonb_build_object('user',u,'status',s,'role',r,'rank',rank));
end $$;

create function public.rj_founder_departments() returns table(id uuid,name text,state text,archived_at timestamptz)
language sql stable security definer set search_path='' as $$
 select d.id,d.name,d.state,d.archived_at from public.departments d where public.rj_is_founder() and (d.verified or d.archived_at is not null) order by d.name
$$;

create function public.rj_archive_department(d uuid,a boolean) returns void
language plpgsql security definer set search_path='' as $$
declare x public.departments%rowtype;
begin
 select * into x from public.departments where id=d for update;
 if not found or a is null then raise exception 'Department unavailable'; end if;
 if a then
  if not x.verified or x.archived_at is not null or not (public.rj_is_founder() or public.is_admin(d)) then raise exception 'Not authorized'; end if;
  update public.departments set archived_at=now(),verified=false where id=d;
  update public.rj_station_displays set revoked=true,call_id=null where department_id=d;
  delete from public.rj_call_codes q using public.rj_calls c where q.call_id=c.id and c.department_id=d;
 else
  if not public.rj_is_founder() or x.archived_at is null then raise exception 'Founder restoration required'; end if;
  update public.departments set archived_at=null,verified=true where id=d;
 end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),case when a then 'department archived' else 'department restored' end,jsonb_build_object('archived',a));
end $$;
revoke all on function public.rj_leave_department(uuid),public.rj_founder_departments(),public.rj_archive_department(uuid,boolean) from public,anon,authenticated;
grant execute on function public.rj_leave_department(uuid),public.rj_founder_departments(),public.rj_archive_department(uuid,boolean) to authenticated;
commit;
