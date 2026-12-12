begin;
-- Install after RC4.6.8. Dispatch narratives remain restricted to attendance managers.
create table if not exists public.rj_dispatch_imports (
 call_id uuid primary key references public.rj_calls(id) on delete cascade,
 department_id uuid not null references public.departments(id),
 incident_number text not null,
 agency text not null,
 aliases text[] not null default '{}',
 narrative text not null,
 imported_by uuid not null references public.profiles(id),
 imported_at timestamptz not null default now(),
 unique(department_id,incident_number)
);
alter table public.rj_dispatch_imports enable row level security;
revoke all on public.rj_dispatch_imports from public,anon,authenticated;
create or replace function public.rj_dispatch_import(d uuid,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n text:=trim(p->>'incident_number'); k text:=trim(p->>'kind'); ag text:=p->>'agency'; nar text:=p->>'narrative'; s timestamptz; e timestamptz; a text[]; cid uuid; matches uuid[]; existing public.rj_dispatch_imports%rowtype; created boolean:=false;
begin
 if auth.uid() is null or public.rj_call_manage(d) is distinct from true then raise exception 'Not authorized'; end if;
 if coalesce(ag,'') !~ '^[A-Z0-9]{2,12}$' or coalesce(n,'') !~ '^[A-Z0-9]{2,12} 20[0-9]{2}-[0-9]{2}-[0-9]{2}//[0-9]{2}:[0-9]{2}$' or split_part(n,' ',1)<>ag or coalesce(length(k),0) not between 1 and 150 or coalesce(length(nar),0) not between 1 and 24000 then raise exception 'Invalid dispatch report';end if;
 s:=(p->>'started_at')::timestamptz; e:=(p->>'ended_at')::timestamptz;
 if s is null or e is null or e<s or e>s+interval '7 days' or s>now()+interval '1 day' then raise exception 'Invalid incident times';end if;
 if jsonb_typeof(p->'aliases') is distinct from 'array' or jsonb_array_length(p->'aliases')>30 then raise exception 'Invalid aliases';end if;
 select coalesce(array_agg(distinct v),'{}') into a from jsonb_array_elements_text(p->'aliases') t(v);
 if exists(select 1 from unnest(a) v where v is null or v !~ '^[A-Z0-9]{2,12} 20[0-9]{2}-[0-9]{2}-[0-9]{2}//[0-9]{2}:[0-9]{2}$' or split_part(v,' ',2)<>split_part(n,' ',2)) then raise exception 'Invalid incident alias';end if;
 perform pg_advisory_xact_lock(hashtext('rj-dispatch:'||d::text));
 select array_agg(distinct c.id) into matches from public.rj_calls c left join public.rj_dispatch_imports i on i.call_id=c.id where c.department_id=d and (upper(trim(c.incident_number))=any(array_append(a,n)) or i.incident_number=any(array_append(a,n)) or i.aliases&&array_append(a,n));
 if coalesce(cardinality(matches),0)>1 then raise exception 'Multiple existing incident matches; reconcile manually';end if;
 cid:=matches[1];
 if cid is not null then
  select * into existing from public.rj_dispatch_imports where call_id=cid;
  if found then return jsonb_build_object('call_id',cid,'status','already imported');end if;
  if exists(select 1 from public.rj_calls where id=cid and (cancelled or abs(extract(epoch from started_at-s))>300)) then raise exception 'Existing record cancelled or time differs; review manually';end if;
 else
  if exists(select 1 from public.rj_calls where department_id=d and abs(extract(epoch from started_at-s))<=300) then raise exception 'Possible duplicate near dispatch time; reconcile incident number manually';end if;
  insert into public.rj_calls(department_id,incident_number,kind,started_at,ended_at,created_by) values(d,n,k,s,e,auth.uid()) returning id into cid;
  created:=true;
 end if;
 insert into public.rj_dispatch_imports(call_id,department_id,incident_number,agency,aliases,narrative,imported_by) values(cid,d,n,ag,a,nar,auth.uid());
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'dispatch report imported',jsonb_build_object('call',cid,'incident_number',n,'created',created));
 return jsonb_build_object('call_id',cid,'status',case when created then 'created' else 'linked to existing incident' end);
end $$;
create or replace function public.rj_dispatch_details(c uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare x public.rj_calls%rowtype; i public.rj_dispatch_imports%rowtype; candidates jsonb;
begin
 select * into x from public.rj_calls where id=c;
 if not found or auth.uid() is null or public.rj_call_manage(x.department_id) is distinct from true then raise exception 'Not authorized';end if;
 select * into i from public.rj_dispatch_imports where call_id=c;
 if not found then return null;end if;
 select coalesce(jsonb_agg(jsonb_build_object('user_id',m.user_id,'radio_id',m.radio_id,'name',public.rj_identity(x.department_id,m.user_id),'evidence',q.evidence)), '[]'::jsonb) into candidates
 from public.memberships m cross join lateral (select string_agg(l,E'\n') evidence from regexp_split_to_table(i.narrative,E'\n') l where l ~* ('^[0-9]{2}:[0-9]{2} '||i.agency||'[: ]') and upper(m.radio_id)=any(regexp_split_to_array(upper(l),'[^A-Z0-9-]+'))) q
 where m.department_id=x.department_id and m.status='active' and coalesce(m.radio_id,'')~'^[A-Za-z0-9-]{2,20}$' and q.evidence is not null;
 return jsonb_build_object('incident_number',i.incident_number,'agency',i.agency,'imported_at',i.imported_at,'narrative',i.narrative,'candidates',candidates);
end $$;
revoke all on function public.rj_dispatch_import(uuid,jsonb),public.rj_dispatch_details(uuid) from public,anon,authenticated;
grant execute on function public.rj_dispatch_import(uuid,jsonb),public.rj_dispatch_details(uuid) to authenticated;
commit;
