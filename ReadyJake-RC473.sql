begin;
alter table public.rj_incident_narratives
 add column if not exists law_enforcement_agency text not null default '',
 add column if not exists law_enforcement_officer text not null default '',
 add column if not exists law_enforcement_incident_number text not null default '';
alter table public.rj_incident_narratives drop constraint if exists rj_incident_narratives_narrative_check;
alter table public.rj_incident_narratives add constraint rj_incident_narratives_narrative_check check (length(narrative)<=24000);

create or replace function public.rj_incident_narrative_list(c uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare x public.rj_calls%rowtype; result jsonb;
begin
 select * into x from public.rj_calls where id=c;
 if not found or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true then raise exception 'Not authorized'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',n.id,'narrative',n.narrative,'author',public.rj_identity(x.department_id,n.author),'created_at',n.created_at,'law_enforcement_agency',n.law_enforcement_agency,'law_enforcement_officer',n.law_enforcement_officer,'law_enforcement_incident_number',n.law_enforcement_incident_number) order by n.id desc),'[]'::jsonb) into result from public.rj_incident_narratives n where n.call_id=c;
 return result;
end $$;

-- Save incident details and report together, preserving report revisions.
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
 update public.rj_calls set incident_number=num,kind=k,started_at=s,ended_at=e where id=c;
 if (n,a,o,r) is distinct from (coalesce(old.narrative,''),coalesce(old.law_enforcement_agency,''),coalesce(old.law_enforcement_officer,''),coalesce(old.law_enforcement_incident_number,'')) then
  insert into public.rj_incident_narratives(call_id,author,narrative,law_enforcement_agency,law_enforcement_officer,law_enforcement_incident_number) values(c,auth.uid(),n,a,o,r);
 end if;
 insert into public.audit_log(department_id,actor,action,detail) values(x.department_id,auth.uid(),'incident details and report saved',jsonb_build_object('call',c));
end $$;

-- Older clients saving a narrative must preserve law enforcement details.
create or replace function public.rj_incident_narrative_save(c uuid,n text) returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype; old public.rj_incident_narratives%rowtype;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true or x.cancelled then raise exception 'Incident unavailable'; end if;
 if coalesce(length(trim(n)),0) not between 1 and 24000 then raise exception 'Narrative must be 1–24000 characters'; end if;
 select * into old from public.rj_incident_narratives where call_id=c order by id desc limit 1;
 insert into public.rj_incident_narratives(call_id,author,narrative,law_enforcement_agency,law_enforcement_officer,law_enforcement_incident_number) values(c,auth.uid(),trim(n),coalesce(old.law_enforcement_agency,''),coalesce(old.law_enforcement_officer,''),coalesce(old.law_enforcement_incident_number,''));
 insert into public.audit_log(department_id,actor,action,detail) values(x.department_id,auth.uid(),'incident narrative revised',jsonb_build_object('call',c));
end $$;
revoke all on function public.rj_incident_edit_report(uuid,jsonb,bigint),public.rj_incident_narrative_list(uuid),public.rj_incident_narrative_save(uuid,text) from public,anon,authenticated;
grant execute on function public.rj_incident_edit_report(uuid,jsonb,bigint),public.rj_incident_narrative_list(uuid),public.rj_incident_narrative_save(uuid,text) to authenticated;
commit;
