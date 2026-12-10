begin;
create table public.rj_training_requirements (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null references public.departments(id),
 label text not null check(length(trim(label)) between 1 and 150),
 match_title text not null default '' check(length(match_title)<=150),
 target_minutes integer not null check(target_minutes between 1 and 525600),
 active boolean not null default true
);
alter table public.rj_training_requirements enable row level security;
revoke all on public.rj_training_requirements from public,anon,authenticated;
grant select on public.rj_training_requirements to authenticated;
grant insert(department_id,label,match_title,target_minutes),update(label,match_title,target_minutes,active) on public.rj_training_requirements to authenticated;
create policy rj_requirement_read on public.rj_training_requirements for select to authenticated using(public.is_member(department_id) and public.rj_module(department_id,'training_records'));
create policy rj_requirement_insert on public.rj_training_requirements for insert to authenticated with check(public.rj_can(department_id,'training') and public.rj_module(department_id,'training_records'));
create policy rj_requirement_update on public.rj_training_requirements for update to authenticated using(public.rj_can(department_id,'training') and public.rj_module(department_id,'training_records')) with check(public.rj_can(department_id,'training') and public.rj_module(department_id,'training_records'));
create trigger rj_requirement_audit after insert or update on public.rj_training_requirements for each row execute function public.log_change();

create function public.rj_requirement_progress(d uuid,y integer)
returns table(requirement_id uuid,label text,match_title text,target_minutes integer,credited_minutes bigint)
language sql stable security definer set search_path='' as $$
 select q.id,q.label,q.match_title,q.target_minutes,coalesce(sum(t.minutes),0)::bigint
 from public.rj_training_requirements q
 left join lateral (
  select e.title,r.minutes from public.rj_training_records r
  join public.rj_training_events e on e.id=r.event_id
  where r.user_id=auth.uid() and e.department_id=d and not e.cancelled
  and extract(year from e.starts_at at time zone 'UTC')=y
  union all
  select m.title,m.minutes from public.rj_manual_training m
  where m.user_id=auth.uid() and m.department_id=d and m.status='verified'
  and extract(year from m.completed_on)=y
 ) t on (q.match_title='' or lower(trim(t.title))=lower(trim(q.match_title)))
 where q.department_id=d and q.active and public.is_member(d)
 and public.rj_module(d,'training_records')
 group by q.id,q.label,q.match_title,q.target_minutes order by q.label
$$;

create function public.rj_import_training(d uuid,rows jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare x jsonb; u uuid; t text; p text; dt date; m integer; n text; s text; inserted integer:=0; skipped integer:=0; pending integer:=0; affected integer;
begin
 if not public.rj_can(d,'training') or not public.rj_module(d,'training_records') or jsonb_typeof(rows) is distinct from 'array' then raise exception 'Not authorized or invalid import'; end if;
 if jsonb_array_length(rows) not between 1 and 250 then raise exception 'Import 1 to 250 rows at a time'; end if;
 for x in select value from jsonb_array_elements(rows) loop
  u:=(x->>'user_id')::uuid; t:=trim(x->>'title'); p:=trim(x->>'provider'); dt:=(x->>'completed_on')::date; m:=(x->>'minutes')::integer; n:=coalesce(x->>'description','');
  if u is null or not exists(select 1 from public.memberships where department_id=d and user_id=u and status='active') then raise exception 'Invalid or inactive member'; end if;
  s:=case when u=auth.uid() then 'pending' else 'verified' end;
  insert into public.rj_manual_training(department_id,user_id,title,provider,completed_on,minutes,description,source,status,entered_by,reviewed_by,reviewed_at)
  values(d,u,t,p,dt,m,n,'historical',s,auth.uid(),case when s='verified' then auth.uid() end,case when s='verified' then now() end)
  on conflict (user_id,(lower(trim(title))),(lower(trim(provider))),completed_on,minutes) do nothing;
  get diagnostics affected=row_count;
  inserted:=inserted+affected; skipped:=skipped+1-affected;
  if s='pending' then pending:=pending+affected; end if;
 end loop;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'historical training CSV imported',jsonb_build_object('inserted',inserted,'skipped',skipped,'pending',pending));
 return jsonb_build_object('inserted',inserted,'skipped',skipped,'pending',pending);
end $$;
revoke all on function public.rj_requirement_progress(uuid,integer),public.rj_import_training(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.rj_requirement_progress(uuid,integer),public.rj_import_training(uuid,jsonb) to authenticated;
commit;
