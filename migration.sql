begin;
alter table public.departments add column if not exists code text check(code ~ '^[A-Z0-9-]{2,12}$');
update public.departments set code='WVFR' where name='Worcester Fire & Rescue' and state='VT' and code is null;
alter table public.rj_training_events add column if not exists max_participants integer check(max_participants between 1 and 10000);
create or replace function public.rj_set_department_code(d uuid,c text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin(d) then raise exception 'Not authorized'; end if;
 update public.departments set code=upper(trim(c)) where id=d;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'department code changed',jsonb_build_object('code',upper(trim(c))));
end $$;
-- Lock the event row for all RSVP changes and capacity edits.
create or replace function public.rj_rsvp(e uuid,r text) returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_training_events%rowtype;
begin
 select * into x from public.rj_training_events where id=e for update;
 if not found or not public.rj_event_access(e,false) or x.cancelled or x.starts_at<=now() or r is null or r not in ('yes','no','maybe') then raise exception 'Event not available for RSVP'; end if;
 if r='yes' and x.max_participants is not null and (select count(*) from public.rj_training_rsvp where event_id=e and response='yes' and user_id<>auth.uid())>=x.max_participants then raise exception 'Training is full'; end if;
 insert into public.rj_training_rsvp(event_id,user_id,response) values(e,auth.uid(),r) on conflict(event_id,user_id) do update set response=excluded.response;
end $$;
create or replace function public.rj_set_capacity(e uuid,n integer) returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_training_events%rowtype;
begin
 select * into x from public.rj_training_events where id=e for update;
 if not found or not public.rj_event_access(e,true) or x.cancelled then raise exception 'Not authorized'; end if;
 if n is not null and (n<1 or n>10000 or n<(select count(*) from public.rj_training_rsvp where event_id=e and response='yes')) then raise exception 'Capacity cannot be below confirmed registrations or outside 1–10000'; end if;
 update public.rj_training_events set max_participants=n where id=e;
 insert into public.audit_log(department_id,actor,action,detail) values(x.department_id,auth.uid(),'training capacity changed',jsonb_build_object('event',e,'capacity',n));
end $$;
create or replace function public.rj_training_summary(e uuid) returns table(department_code text,yes_count bigint,maybe_count bigint,no_count bigint) language sql stable security definer set search_path='' as $$
 select coalesce(d.code,d.name),count(*) filter(where r.response='yes'),count(*) filter(where r.response='maybe'),count(*) filter(where r.response='no') from public.rj_training_events t join public.departments d on d.id=t.department_id left join public.rj_training_rsvp r on r.event_id=t.id where t.id=e and public.rj_event_access(e,false) group by d.id,d.code,d.name
$$;
grant insert(max_participants) on public.rj_training_events to authenticated;
revoke all on function public.rj_set_department_code(uuid,text),public.rj_set_capacity(uuid,integer),public.rj_training_summary(uuid),public.rj_rsvp(uuid,text) from public,anon,authenticated;
grant execute on function public.rj_set_department_code(uuid,text),public.rj_set_capacity(uuid,integer),public.rj_training_summary(uuid),public.rj_rsvp(uuid,text) to authenticated;
commit;
