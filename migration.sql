begin;
create table public.rj_training_codes (
 event_id uuid primary key references public.rj_training_events(id),
 token uuid unique not null,
 expires_at timestamptz not null
);
create table public.rj_training_checkins (
 event_id uuid references public.rj_training_events(id),
 user_id uuid references public.profiles(id),
 arrived_at timestamptz not null default now(),
 primary key(event_id,user_id)
);
alter table public.rj_training_codes enable row level security;
alter table public.rj_training_checkins enable row level security;
revoke all on public.rj_training_codes, public.rj_training_checkins from public,anon,authenticated;
grant select on public.rj_training_checkins to authenticated;
create policy rj_training_checkin_read on public.rj_training_checkins for select to authenticated using (
 public.rj_event_access(event_id,false) and (user_id=auth.uid() or public.rj_event_access(event_id,true))
);
create function public.rj_open_training_checkin(e uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare tok uuid:=gen_random_uuid();
begin
 if not public.rj_event_access(e,true) or not exists(
 select 1 from public.rj_training_events where id=e and not cancelled
 and starts_at<=now()+interval '30 minutes'
 and starts_at+planned_minutes*interval '1 minute'>now()-interval '30 minutes'
 ) then raise exception 'Check-in unavailable'; end if;
 insert into public.rj_training_codes values(e,tok,now()+interval '15 minutes')
 on conflict(event_id) do update set token=excluded.token,expires_at=excluded.expires_at;
 return tok;
end $$;
create function public.rj_training_checkin(tok uuid) returns text
language plpgsql security definer set search_path='' as $$
declare e uuid; t text;
begin
 select a.id,a.title into e,t from public.rj_training_events a
 join public.rj_training_codes c on c.event_id=a.id
 where c.token=tok and c.expires_at>now() and not a.cancelled;
 if e is null or not public.rj_event_access(e,false) then raise exception 'Invalid or expired training check-in'; end if;
 insert into public.rj_training_checkins(event_id,user_id) values(e,auth.uid()) on conflict do nothing;
 return t;
end $$;
create function public.rj_edit_training(e uuid,t text,dt timestamptz,l text,m integer,n text) returns void
language plpgsql security definer set search_path='' as $$
declare old public.rj_training_events%rowtype;
begin
 select * into old from public.rj_training_events where id=e for update;
 if not found or old.cancelled or not public.rj_event_access(e,true) then raise exception 'Not authorized'; end if;
 if (dt is distinct from old.starts_at or m is distinct from old.planned_minutes) and (exists(select 1 from public.rj_training_checkins where event_id=e) or exists(select 1 from public.rj_training_records where event_id=e)) then raise exception 'Cannot change date or duration after attendance is recorded'; end if;
 update public.rj_training_events set title=trim(t),starts_at=dt,location=coalesce(l,''),planned_minutes=m,description=coalesce(n,'') where id=e;
 delete from public.rj_training_codes where event_id=e;
 insert into public.audit_log(department_id,actor,action,detail) values(old.department_id,auth.uid(),'training edited',jsonb_build_object('event',e,'previous',to_jsonb(old)));
end $$;
revoke all on function public.rj_open_training_checkin(uuid),public.rj_training_checkin(uuid),public.rj_edit_training(uuid,text,timestamptz,text,integer,text) from public,anon,authenticated;
grant execute on function public.rj_open_training_checkin(uuid),public.rj_training_checkin(uuid),public.rj_edit_training(uuid,text,timestamptz,text,integer,text) to authenticated;
commit;
