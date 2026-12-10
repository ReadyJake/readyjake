begin;
create table public.rj_officer_permissions (
 department_id uuid not null, user_id uuid not null,
 permission text not null check(permission in ('training','events','attendance','qualifications','equipment')),
 primary key(department_id,user_id,permission),
 foreign key(department_id,user_id) references public.memberships(department_id,user_id)
);
alter table public.rj_officer_permissions enable row level security;
revoke all on public.rj_officer_permissions from public,anon,authenticated;
grant select on public.rj_officer_permissions to authenticated;
create policy rj_permissions_read on public.rj_officer_permissions for select to authenticated using(public.is_admin(department_id) or (user_id=auth.uid() and public.is_member(department_id)));
create function public.rj_can(d uuid,k text) returns boolean language sql stable security definer set search_path='' as $$
 select public.is_admin(d) or (public.is_member(d) and exists(select 1 from public.rj_officer_permissions p where p.department_id=d and p.user_id=auth.uid() and p.permission=k));
$$;
create function public.rj_set_permission(d uuid,u uuid,k text,enabled boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin(d) or enabled is null or k is null or k not in ('training','events','attendance','qualifications','equipment') or not exists(select 1 from public.memberships where department_id=d and user_id=u and status='active') then raise exception 'Not authorized or invalid member/permission'; end if;
 if enabled then insert into public.rj_officer_permissions values(d,u,k) on conflict do nothing; else delete from public.rj_officer_permissions where department_id=d and user_id=u and permission=k; end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'officer permission changed',jsonb_build_object('member',u,'permission',k,'enabled',enabled));
end $$;
create function public.rj_officer_roster(d uuid,k text) returns table(user_id uuid,display_name text) language sql stable security definer set search_path='' as $$
 select m.user_id,p.display_name from public.memberships m join public.profiles p on p.id=m.user_id where m.department_id=d and m.status='active' and k in ('training','events','attendance','qualifications','equipment') and public.rj_can(d,k) and case k when 'training' then (public.rj_module(d,'training_calendar') or public.rj_module(d,'training_records')) when 'events' then public.rj_module(d,'training_calendar') when 'attendance' then public.rj_module(d,'attendance') else public.rj_module(d,'personnel') end order by p.display_name;
$$;
create function public.rj_event_assignments(d uuid) returns table(assignment text) language sql stable security definer set search_path='' as $$
 select distinct a.assignment from public.rj_member_assignments a join public.memberships m on m.department_id=a.department_id and m.user_id=a.user_id where a.department_id=d and m.status='active' and public.rj_can(d,'events') and public.rj_module(d,'training_calendar') order by a.assignment;
$$;
revoke all on function public.rj_can(uuid,text),public.rj_set_permission(uuid,uuid,text,boolean),public.rj_officer_roster(uuid,text),public.rj_event_assignments(uuid) from public,anon,authenticated;
grant execute on function public.rj_can(uuid,text),public.rj_set_permission(uuid,uuid,text,boolean),public.rj_officer_roster(uuid,text),public.rj_event_assignments(uuid) to authenticated;
-- Remove delegated privileges when membership ceases to be active.
create function public.rj_clear_permissions() returns trigger language plpgsql security definer set search_path='' as $$
begin if new.status<>'active' then delete from public.rj_officer_permissions where department_id=new.department_id and user_id=new.user_id; end if; return new; end $$;
revoke all on function public.rj_clear_permissions() from public,anon,authenticated;
create trigger rj_membership_permission_reset after update of status on public.memberships for each row execute function public.rj_clear_permissions();
create or replace function public.rj_event_access(e uuid, admin_only boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rj_training_events t where t.id=e
 and public.rj_module(t.department_id,'training_calendar')
 and case when admin_only then public.rj_can(t.department_id,'training') else public.is_member(t.department_id) end)
$$;
create or replace function public.rj_verify_training(e uuid,u uuid,m integer) returns void language plpgsql security definer set search_path='' as $$
declare d uuid;
begin
 select department_id into d from public.rj_training_events where id=e and not cancelled and starts_at<=now() for update;
 if d is null or not public.rj_can(d,'training') or not public.rj_module(d,'training_calendar') or not public.rj_module(d,'training_records') or u=auth.uid() or not exists(select 1 from public.memberships where department_id=d and user_id=u and status='active') then raise exception 'Cannot verify attendance (requires another authorized officer for your own record)'; end if;
 insert into public.rj_training_records(event_id,user_id,minutes,verified_by) values(e,u,m,auth.uid()) on conflict(event_id,user_id) do update set minutes=excluded.minutes,verified_by=excluded.verified_by,verified_at=now();
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'training verified',jsonb_build_object('event',e,'member',u,'minutes',m));
end $$;
create or replace function public.rj_enter_manual(d uuid, people uuid[], t text, p text, dt date, m integer, notes text, historical boolean)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid; s text;
begin
 if auth.uid() is null or historical is null or not public.is_member(d)
 or not public.rj_module(d,'training_records') or coalesce(cardinality(people),0) not between 1 and 250
 or (historical and not public.rj_can(d,'training'))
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
create or replace function public.rj_review_manual(x uuid, decision boolean, note text)
returns void language plpgsql security definer set search_path='' as $$
declare r public.rj_manual_training%rowtype;
begin
 select * into r from public.rj_manual_training where id=x for update;
 if not found or decision is null or r.status<>'pending' or r.user_id=auth.uid() or not public.rj_can(r.department_id,'training') or not public.rj_module(r.department_id,'training_records') then raise exception 'Not authorized to review'; end if;
 update public.rj_manual_training set status=case when decision then 'verified' else 'denied' end,reviewed_by=auth.uid(),reviewed_at=now(),review_note=left(coalesce(note,''),1000) where id=x;
 insert into public.audit_log(department_id,actor,action,detail) values(r.department_id,auth.uid(),'manual training reviewed',jsonb_build_object('record',x,'approved',decision));
end $$;
create or replace function public.rj_create_session(d uuid,k text,t text,dt timestamptz,m integer,n text) returns uuid language plpgsql security definer set search_path='' as $$
declare e uuid;
begin
 if not public.rj_can(d,'attendance') or not public.rj_module(d,'attendance') then raise exception 'Not authorized'; end if;
 insert into public.rj_sessions(department_id,kind,title,starts_at,minutes,description,created_by) values(d,k,trim(t),dt,m,coalesce(n,''),auth.uid()) returning id into e;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'attendance session created',jsonb_build_object('session',e));
 return e;
end $$;
create or replace function public.rj_open_checkin(e uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare d uuid; tok uuid:=gen_random_uuid();
begin
 select department_id into d from public.rj_sessions where id=e and starts_at<=now()+interval '30 minutes' and starts_at+minutes*interval '1 minute'>now()-interval '30 minutes';
 if d is null or not public.rj_can(d,'attendance') or not public.rj_module(d,'attendance') then raise exception 'Check-in is available only near the session time'; end if;
 insert into public.rj_session_codes values(e,tok,now()+interval '15 minutes') on conflict(session_id) do update set token=excluded.token,expires_at=excluded.expires_at;
 return tok;
end $$;
create or replace function public.rj_back_attendance(e uuid,people uuid[]) returns void language plpgsql security definer set search_path='' as $$
declare d uuid; u uuid;
begin
 select department_id into d from public.rj_sessions where id=e and starts_at<=now();
 if d is null or not public.rj_can(d,'attendance') or not public.rj_module(d,'attendance') or coalesce(cardinality(people),0) not between 1 and 250 then raise exception 'Not authorized or invalid attendees'; end if;
 foreach u in array people loop
 if not exists(select 1 from public.memberships where department_id=d and user_id=u and status='active') then raise exception 'Attendee must be an active member'; end if;
 insert into public.rj_session_attendance values(e,u,'officer',auth.uid(),now()) on conflict do nothing;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'attendance entered',jsonb_build_object('session',e,'member',u));
 end loop;
end $$;
create or replace function public.rj_calendar_access(e uuid,manage boolean) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rj_calendar_events c where c.id=e and public.rj_module(c.department_id,'training_calendar') and public.rj_calendar_audience(e,auth.uid()) and (not manage or public.rj_can(c.department_id,'events')));
$$;
create or replace function public.rj_calendar_create(d uuid,k text,t text,dt timestamptz,m integer,l text,n text,a text,people uuid[],groups text[],r boolean,b boolean,q boolean,cap integer) returns uuid language plpgsql security definer set search_path='' as $$
declare e uuid;
begin
 if not public.rj_can(d,'events') or not public.rj_module(d,'training_calendar') then raise exception 'Not authorized'; end if;
 if exists(select 1 from unnest(coalesce(people,'{}'::uuid[])) p where not exists(select 1 from public.memberships x where x.department_id=d and x.user_id=p and x.status='active')) then raise exception 'Invalid invited member'; end if;
 insert into public.rj_calendar_events(department_id,created_by,category,title,starts_at,minutes,location,description,audience,invitees,assignments,rsvp_enabled,attendance_enabled,qr_enabled,max_participants) values(d,auth.uid(),trim(k),trim(t),dt,m,coalesce(l,''),coalesce(n,''),a,coalesce(people,'{}'),coalesce(groups,'{}'),r,b,q,cap) returning id into e;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'calendar event created',jsonb_build_object('event',e)); return e;
end $$;
create or replace function public.rj_submit_qualification(
 d uuid,u uuid,c text,t text,i text,num text,earned date,k text,expiry date,n text
) returns uuid language plpgsql security definer set search_path='' as $$
declare q uuid;
begin
 if auth.uid() is null or not public.is_member(d)
 or not public.rj_module(d,'personnel')
 or (u is distinct from auth.uid() and not public.rj_can(d,'qualifications'))
 or not exists(select 1 from public.memberships where department_id=d and user_id=u and status='active')
 then raise exception 'Not authorized'; end if;
 insert into public.rj_qualifications(department_id,user_id,category,title,issuer,credential_number,earned_on,expiry_kind,expires_on,notes,entered_by)
 values(d,u,c,trim(t),trim(i),coalesce(trim(num),''),earned,k,expiry,coalesce(n,''),auth.uid()) returning id into q;
 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'qualification submitted',jsonb_build_object('record',q,'member',u));
 return q;
end $$;
create or replace function public.rj_review_qualification(q uuid,approve boolean,n text)
returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_qualifications%rowtype;
begin
 select * into x from public.rj_qualifications where id=q for update;
 if not found or approve is null or x.status<>'pending'
 or x.user_id=auth.uid() or not public.rj_can(x.department_id,'qualifications')
 or not public.rj_module(x.department_id,'personnel')
 then raise exception 'Not authorized to review'; end if;
 update public.rj_qualifications set status=case when approve then 'verified' else 'denied' end,
 reviewed_by=auth.uid(),reviewed_at=now(),review_note=left(coalesce(n,''),1000) where id=q;
 insert into public.audit_log(department_id,actor,action,detail)
 values(x.department_id,auth.uid(),'qualification reviewed',jsonb_build_object('record',q,'approved',approve));
end $$;
drop policy rj_event_insert on public.rj_training_events;
create policy rj_event_insert on public.rj_training_events for insert to authenticated with check(public.rj_can(department_id,'training') and public.rj_module(department_id,'training_calendar') and created_by=auth.uid());
drop policy rj_event_cancel on public.rj_training_events;
create policy rj_event_cancel on public.rj_training_events for update to authenticated using(public.rj_can(department_id,'training') and public.rj_module(department_id,'training_calendar')) with check(public.rj_can(department_id,'training') and public.rj_module(department_id,'training_calendar'));
drop policy rj_manual_read on public.rj_manual_training;
create policy rj_manual_read on public.rj_manual_training for select to authenticated
using(user_id=auth.uid() or (public.rj_can(department_id,'training') and public.rj_module(department_id,'training_records')));
drop policy rj_attendance_read on public.rj_session_attendance;
create policy rj_attendance_read on public.rj_session_attendance for select to authenticated using(exists(select 1 from public.rj_sessions s where s.id=session_id and (user_id=auth.uid() or public.rj_can(s.department_id,'attendance'))));
drop policy rj_qualification_read on public.rj_qualifications;
create policy rj_qualification_read on public.rj_qualifications
for select to authenticated using(user_id=auth.uid() or
 (public.rj_can(department_id,'qualifications') and public.rj_module(department_id,'personnel')));
drop policy rj_sizes_read on public.rj_ppe_sizes;
create policy rj_sizes_read on public.rj_ppe_sizes for select to authenticated using (
 user_id=auth.uid() or exists(select 1 from public.memberships m where m.user_id=rj_ppe_sizes.user_id and m.status='active' and public.rj_can(m.department_id,'equipment') and public.rj_module(m.department_id,'personnel'))
);
drop policy rj_issued_read on public.rj_issued_equipment;
create policy rj_issued_read on public.rj_issued_equipment for select to authenticated using(user_id=auth.uid() or (public.rj_can(department_id,'equipment') and public.rj_module(department_id,'personnel')));
drop policy rj_issued_insert on public.rj_issued_equipment;
create policy rj_issued_insert on public.rj_issued_equipment for insert to authenticated with check(public.rj_can(department_id,'equipment') and public.rj_module(department_id,'personnel') and exists(select 1 from public.memberships m where m.department_id=rj_issued_equipment.department_id and m.user_id=rj_issued_equipment.user_id and m.status='active'));
drop policy rj_issued_update on public.rj_issued_equipment;
create policy rj_issued_update on public.rj_issued_equipment for update to authenticated using(public.rj_can(department_id,'equipment') and public.rj_module(department_id,'personnel')) with check(public.rj_can(department_id,'equipment') and public.rj_module(department_id,'personnel'));
create function public.rj_active_member(d uuid,u uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.rj_can(d,'equipment') and exists(select 1 from public.memberships m where m.department_id=d and m.user_id=u and m.status='active');
$$;
revoke all on function public.rj_active_member(uuid,uuid) from public,anon,authenticated;
grant execute on function public.rj_active_member(uuid,uuid) to authenticated;
create function public.rj_can_read_size(u uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.memberships m where m.user_id=u and m.status='active' and public.rj_can(m.department_id,'equipment') and public.rj_module(m.department_id,'personnel'));
$$;
revoke all on function public.rj_can_read_size(uuid) from public,anon,authenticated;
grant execute on function public.rj_can_read_size(uuid) to authenticated;
drop policy rj_sizes_read on public.rj_ppe_sizes;
create policy rj_sizes_read on public.rj_ppe_sizes for select to authenticated using(user_id=auth.uid() or public.rj_can_read_size(user_id));
drop policy rj_issued_insert on public.rj_issued_equipment;
create policy rj_issued_insert on public.rj_issued_equipment for insert to authenticated with check(public.rj_module(department_id,'personnel') and public.rj_active_member(department_id,user_id));
create or replace function public.rj_evidence_access(p text, writing boolean)
returns boolean
language plpgsql stable security definer set search_path=''
as $$
declare
 parts text[] := string_to_array(p,'/');
 rid uuid;
 owner_id uuid;
 dept uuid;
 st text;
 module_key text;
begin
 if auth.uid() is null or writing is null
 or cardinality(parts)<>3
 or parts[2] !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
 or parts[3] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}_[A-Za-z0-9_.-]{1,120}$'
 then return false; end if;
 rid:=parts[2]::uuid;
 if parts[1]='qualification' then
  select user_id,department_id,status into owner_id,dept,st
  from public.rj_qualifications where id=rid;
  module_key:='personnel';
 elsif parts[1]='training' then
  select user_id,department_id,status into owner_id,dept,st
  from public.rj_manual_training where id=rid;
  module_key:='training_records';
 else return false;
 end if;
 if owner_id is null then return false; end if;
 if writing then
  return st='pending' and public.rj_module(dept,module_key)
   and (public.rj_can(dept,case when module_key='personnel' then 'qualifications' else 'training' end) or (owner_id=auth.uid() and public.is_member(dept)));
 end if;
 return owner_id=auth.uid() or
  (public.rj_can(dept,case when module_key='personnel' then 'qualifications' else 'training' end) and public.rj_module(dept,module_key));
end $$;
commit;
