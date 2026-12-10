begin;
-- Founder assigns verified departments to a shared district identifier.
alter table public.departments add column if not exists district_key text;
create function public.rj_set_district(d uuid,k text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.rj_is_founder() then raise exception 'Not authorized'; end if;
 if k is not null and (length(trim(k)) not between 1 and 100) then raise exception 'Invalid district'; end if;
 update public.departments set district_key=lower(trim(k)) where id=d and verified;
 if not found then raise exception 'Verified department not found'; end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'district assigned',jsonb_build_object('district',k));
end $$;
alter table public.rj_training_events add column shared_district boolean not null default false;
alter table public.rj_training_events add column invited_departments uuid[] not null default '{}';
alter table public.rj_training_rsvp add column representing_department uuid references public.departments(id);
update public.rj_training_rsvp r set representing_department=e.department_id from public.rj_training_events e where e.id=r.event_id;
alter table public.rj_training_rsvp alter column representing_department set not null;
-- Eligibility uses verified, active department memberships only.
create function public.rj_training_eligible(e uuid,u uuid,d uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rj_training_events t join public.departments h on h.id=t.department_id and h.verified join public.departments v on v.id=d and v.verified join public.memberships m on m.department_id=d and m.user_id=u and m.status='active' where t.id=e and (d=h.id or (public.rj_module(h.id,'district_calendar') and public.rj_module(d,'district_calendar') and (d=any(t.invited_departments) or (t.shared_district and h.district_key is not null and h.district_key=v.district_key)))))
$$;
create or replace function public.rj_event_access(e uuid,admin_only boolean) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rj_training_events t where t.id=e and public.rj_module(t.department_id,'training_calendar') and (case when admin_only then public.rj_can(t.department_id,'training') else exists(select 1 from public.memberships m where m.user_id=auth.uid() and public.rj_training_eligible(e,auth.uid(),m.department_id)) end))
$$;
drop policy rj_event_read on public.rj_training_events;
create policy rj_event_read on public.rj_training_events for select to authenticated using(public.rj_event_access(id,false));
create function public.rj_share_training(e uuid,shared boolean,invitees uuid[]) returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_training_events%rowtype;
begin
 select * into x from public.rj_training_events where id=e for update;
 if not found or not public.rj_event_access(e,true) or not public.rj_module(x.department_id,'district_calendar') or x.cancelled or x.starts_at<=now() or shared is null then raise exception 'Sharing unavailable'; end if;
 if shared and not exists(select 1 from public.departments where id=x.department_id and district_key is not null) then raise exception 'Founder must assign a district first'; end if;
 if coalesce(cardinality(invitees),0)>250 or exists(select 1 from unnest(coalesce(invitees,'{}')) v where not exists(select 1 from public.departments d where d.id=v and d.verified and public.rj_module(d.id,'district_calendar'))) then raise exception 'Invalid invited department'; end if;
 -- Do not withdraw access after any registration or arrival; prevents orphaning attendance.
 if exists(select 1 from public.rj_training_rsvp where event_id=e) or exists(select 1 from public.rj_training_checkins where event_id=e) then
 if (x.shared_district and not shared) or not (x.invited_departments <@ coalesce(invitees,'{}')) then raise exception 'Cannot remove sharing after registration'; end if; end if;
 update public.rj_training_events set shared_district=shared,invited_departments=coalesce(invitees,'{}') where id=e;
 insert into public.audit_log(department_id,actor,action,detail) values(x.department_id,auth.uid(),'training sharing changed',jsonb_build_object('event',e,'district',shared,'invited',invitees));
end $$;
create function public.rj_rsvp_as(e uuid,r text,d uuid) returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_training_events%rowtype;
begin
 select * into x from public.rj_training_events where id=e for update;
 if not found or not public.rj_event_access(e,false) or not public.rj_training_eligible(e,auth.uid(),d) or x.cancelled or x.starts_at<=now() or r is null or r not in ('yes','maybe','no') then raise exception 'RSVP unavailable'; end if;
 if r='yes' and x.max_participants is not null and (select count(*) from public.rj_training_rsvp where event_id=e and response='yes' and user_id<>auth.uid())>=x.max_participants then raise exception 'Training is full'; end if;
 insert into public.rj_training_rsvp(event_id,user_id,response,representing_department) values(e,auth.uid(),r,d) on conflict(event_id,user_id) do update set response=excluded.response,representing_department=excluded.representing_department;
end $$;
create or replace function public.rj_rsvp(e uuid,r text) returns void language plpgsql security definer set search_path='' as $$
begin perform public.rj_rsvp_as(e,r,(select department_id from public.rj_training_events where id=e)); end $$;
create or replace function public.rj_training_summary(e uuid) returns table(department_code text,yes_count bigint,maybe_count bigint,no_count bigint) language sql stable security definer set search_path='' as $$
 select coalesce(d.code,d.name),count(*) filter(where r.response='yes'),count(*) filter(where r.response='maybe'),count(*) filter(where r.response='no') from public.rj_training_rsvp r join public.departments d on d.id=r.representing_department where r.event_id=e and public.rj_event_access(e,false) group by d.id,d.code,d.name order by d.name
$$;
create function public.rj_training_participants(e uuid) returns table(user_id uuid,display_name text) language sql stable security definer set search_path='' as $$
 select distinct p.id,p.display_name from public.profiles p join public.memberships m on m.user_id=p.id join public.rj_training_events t on t.id=e where public.rj_event_access(e,true) and public.rj_training_eligible(e,p.id,m.department_id) and (m.department_id=t.department_id or exists(select 1 from public.rj_training_rsvp r where r.event_id=e and r.user_id=p.id) or exists(select 1 from public.rj_training_checkins c where c.event_id=e and c.user_id=p.id)) order by p.display_name
$$;
create or replace function public.rj_verify_training(e uuid,u uuid,m integer) returns void language plpgsql security definer set search_path='' as $$
declare d uuid;
begin
 select department_id into d from public.rj_training_events where id=e and not cancelled and starts_at<=now() for update;
 if d is null or not public.rj_event_access(e,true) or not public.rj_module(d,'training_records') or u=auth.uid() or not exists(select 1 from public.rj_training_participants(e) p where p.user_id=u) then raise exception 'Cannot verify attendance'; end if;
 insert into public.rj_training_records(event_id,user_id,minutes,verified_by) values(e,u,m,auth.uid()) on conflict(event_id,user_id) do update set minutes=excluded.minutes,verified_by=excluded.verified_by,verified_at=now();
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'training verified',jsonb_build_object('event',e,'member',u,'minutes',m));
end $$;
revoke all on function public.rj_training_eligible(uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.rj_set_district(uuid,text),public.rj_share_training(uuid,boolean,uuid[]),public.rj_rsvp_as(uuid,text,uuid),public.rj_training_participants(uuid) from public,anon,authenticated;
grant execute on function public.rj_set_district(uuid,text),public.rj_share_training(uuid,boolean,uuid[]),public.rj_rsvp_as(uuid,text,uuid),public.rj_training_participants(uuid) to authenticated;
create function public.rj_my_training_departments(e uuid) returns table(id uuid,name text,code text) language sql stable security definer set search_path='' as $$
 select d.id,d.name,d.code from public.departments d join public.memberships m on m.department_id=d.id and m.user_id=auth.uid() where public.rj_event_access(e,false) and public.rj_training_eligible(e,auth.uid(),d.id) order by d.name
$$;
revoke all on function public.rj_my_training_departments(uuid) from public,anon,authenticated;
grant execute on function public.rj_my_training_departments(uuid) to authenticated;
commit;
