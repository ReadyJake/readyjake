begin;
alter table public.rj_calls
 add column if not exists run_number text,
 add column if not exists call_category text,
 add column if not exists dispatch_category text;
alter table public.rj_calls drop constraint if exists rj_run_number_length;
alter table public.rj_calls add constraint rj_run_number_length check (length(run_number)<=80);
alter table public.rj_calls drop constraint if exists rj_call_category_check;
alter table public.rj_calls add constraint rj_call_category_check check (call_category in ('fire','ems','both','unclassified'));
alter table public.rj_calls drop constraint if exists rj_dispatch_category_check;
alter table public.rj_calls add constraint rj_dispatch_category_check check (dispatch_category in ('fire','ems','both'));
-- Infer classification from the original dispatch identifiers, including aliases.
create or replace function public.rj_dispatch_category_for(n text, a text[])
returns text language sql immutable set search_path='' as $$
 select case when f and m then 'both' when f then 'fire' when m then 'ems' else null end
 from (select coalesce(bool_or(upper(trim(v)) ~ '^WORF( |$)'),false) f,
 coalesce(bool_or(upper(trim(v)) ~ '^WORM( |$)'),false) m
 from unnest(array_append(coalesce(a,array[]::text[]),n)) t(v)) q;
$$;
create or replace function public.rj_sync_dispatch_category()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.rj_calls set dispatch_category=public.rj_dispatch_category_for(new.incident_number,new.aliases) where id=new.call_id and department_id=new.department_id;
 return new;
end $$;
revoke all on function public.rj_sync_dispatch_category() from public,anon,authenticated;
drop trigger if exists rj_sync_dispatch_category on public.rj_dispatch_imports;
create trigger rj_sync_dispatch_category after insert or update on public.rj_dispatch_imports for each row execute function public.rj_sync_dispatch_category();
update public.rj_calls c set dispatch_category=public.rj_dispatch_category_for(i.incident_number,i.aliases) from public.rj_dispatch_imports i where i.call_id=c.id and i.department_id=c.department_id;
create or replace function public.rj_incident_edit_report(c uuid,p jsonb,expected_revision bigint) returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; old public.rj_incident_narratives%rowtype;
 num text:=trim(p->>'incident_number'); k text:=trim(p->>'kind');
 s timestamptz:=(p->>'started_at')::timestamptz; e timestamptz:=(p->>'ended_at')::timestamptz;
 n text:=coalesce(trim(p->>'narrative'),''); a text:=coalesce(trim(p->>'law_enforcement_agency'),''); o text:=coalesce(trim(p->>'law_enforcement_officer'),''); r text:=coalesce(trim(p->>'law_enforcement_incident_number'),'');
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true or x.cancelled then raise exception 'Incident unavailable or officer permission required'; end if;
 if coalesce(length(num),0) not between 1 and 150 or coalesce(length(k),0) not between 1 and 150 or s is null or (e is not null and e<s) or length(n)>24000 or greatest(length(a),length(o),length(r))>150 then raise exception 'Invalid incident details'; end if;
 select * into old from public.rj_incident_narratives where call_id=c order by id desc limit 1;
 if old.id is distinct from expected_revision then raise exception 'Report changed since opening. Reopen the incident before saving.'; end if;
 if exists(select 1 from public.rj_calls t where t.department_id=x.department_id and t.id<>c and lower(trim(t.incident_number))=lower(num)) then raise exception 'Incident number already exists'; end if;
 update public.rj_calls set incident_number=num,kind=k,started_at=s,ended_at=e,run_number=case when p ? 'run_number' then nullif(trim(p->>'run_number'),'') else x.run_number end,call_category=case when p ? 'call_category' then nullif(p->>'call_category','') else x.call_category end where id=c;
 if (n,a,o,r) is distinct from (coalesce(old.narrative,''),coalesce(old.law_enforcement_agency,''),coalesce(old.law_enforcement_officer,''),coalesce(old.law_enforcement_incident_number,'')) then
  insert into public.rj_incident_narratives(call_id,author,narrative,law_enforcement_agency,law_enforcement_officer,law_enforcement_incident_number) values(c,auth.uid(),n,a,o,r);
 end if;
 insert into public.audit_log(department_id,actor,action,detail) values(x.department_id,auth.uid(),'incident details and report saved',jsonb_build_object('call',c));
end $$;

revoke all on function public.rj_incident_edit_report(uuid,jsonb,bigint) from public,anon,authenticated;
grant execute on function public.rj_incident_edit_report(uuid,jsonb,bigint) to authenticated;
commit;
