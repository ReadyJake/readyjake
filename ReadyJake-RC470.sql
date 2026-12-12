begin;
create table if not exists public.rj_incident_narratives (
 id bigint generated always as identity primary key,
 call_id uuid not null references public.rj_calls(id) on delete cascade,
 author uuid not null references public.profiles(id),
 narrative text not null check(length(narrative) between 1 and 24000),
 created_at timestamptz not null default now()
);
alter table public.rj_incident_narratives enable row level security;
revoke all on public.rj_incident_narratives from public,anon,authenticated;
create or replace function public.rj_incident_narrative_save(c uuid,n text) returns void language plpgsql security definer set search_path='' as $$
declare x public.rj_calls%rowtype;
begin
 select * into x from public.rj_calls where id=c for update;
 if not found or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true or x.cancelled then raise exception 'Incident unavailable'; end if;
 if coalesce(length(trim(n)),0) not between 1 and 24000 then raise exception 'Narrative must be 1–24000 characters'; end if;
 insert into public.rj_incident_narratives(call_id,author,narrative) values(c,auth.uid(),trim(n));
 insert into public.audit_log(department_id,actor,action,detail) values(x.department_id,auth.uid(),'incident narrative revised',jsonb_build_object('call',c));
end $$;
create or replace function public.rj_incident_narrative_list(c uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare x public.rj_calls%rowtype; result jsonb;
begin
 select * into x from public.rj_calls where id=c;
 if not found or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true then raise exception 'Not authorized'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',n.id,'narrative',n.narrative,'author',public.rj_identity(x.department_id,n.author),'created_at',n.created_at) order by n.id desc),'[]'::jsonb) into result from public.rj_incident_narratives n where n.call_id=c;
 return result;
end $$;
revoke all on function public.rj_incident_narrative_save(uuid,text),public.rj_incident_narrative_list(uuid) from public,anon,authenticated;
grant execute on function public.rj_incident_narrative_save(uuid,text),public.rj_incident_narrative_list(uuid) to authenticated;
commit;
