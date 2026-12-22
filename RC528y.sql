-- ReadyJake RC528y: department-specific apparatus operator qualifications.
begin;
set local lock_timeout='10s';
create table if not exists public.rj_apparatus_qualifications (
 department_id uuid not null references public.departments(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 apparatus_id uuid not null references public.rj_apparatus(id) on delete cascade,
 status text not null check(status in ('training','qualified','revoked')),
 scope text not null check(scope in ('drive','operate','both')),
 qualified_on date,
 expires_on date,
 notes text not null default '' check(char_length(notes)<=2000),
 updated_by uuid not null,
 updated_at timestamptz not null default now(),
 primary key(department_id,user_id,apparatus_id),
 check(status<>'qualified' or qualified_on is not null),
 check(expires_on is null or (qualified_on is not null and expires_on>=qualified_on))
);
alter table public.rj_apparatus_qualifications enable row level security;
revoke all on public.rj_apparatus_qualifications from public,anon,authenticated;

-- Existing qualification permission is the authorization to sign off apparatus.
create or replace function public.rj528y_access(d uuid,u uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
  select 1 from public.departments a
  join public.memberships m on m.department_id=a.id and m.user_id=auth.uid() and m.status='active'
  join public.memberships target on target.department_id=a.id and target.user_id=u and target.status='active'
  where a.id=d and a.verified and a.archived_at is null
  and (u=auth.uid() or m.role='admin' or exists(select 1 from public.rj_officer_permissions p
       where p.department_id=d and p.user_id=auth.uid() and p.permission='qualifications'))
 ) and coalesce(public.rj_module(d,'personnel'),false) and coalesce(public.rj_module(d,'apparatus'),false);
$$;
create or replace function public.rj528y_manage(d uuid,u uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select public.rj528y_access(d,u) and exists(
 select 1 from public.memberships m where m.department_id=d and m.user_id=auth.uid() and m.status='active'
 and (m.role='admin' or exists(select 1 from public.rj_officer_permissions p
 where p.department_id=d and p.user_id=auth.uid() and p.permission='qualifications')))
 and (u<>auth.uid() or coalesce(public.rj514a_self_cert_review(d),false));
$$;

create or replace function public.rj528y_list(d uuid,u uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.rj528y_access(d,u) is distinct from true then raise exception 'Apparatus qualifications unavailable for this membership or department' using errcode='42501';end if;
 return jsonb_build_object('can_edit',public.rj528y_manage(d,u),'units',coalesce((
 select jsonb_agg(jsonb_build_object('id',a.id,'unit_number',a.unit_number,'name',a.name,'kind',a.kind,'service_status',a.status,
 'qualification',case when q.apparatus_id is null then null else jsonb_build_object(
 'status',q.status,'scope',q.scope,'qualified_on',q.qualified_on,'expires_on',q.expires_on,'notes',q.notes,
 'updated_at',q.updated_at,'updated_by_name',coalesce(p.display_name,'Former officer')) end)
 order by a.unit_number,a.name)
 from public.rj_apparatus a
 left join public.rj_apparatus_qualifications q on q.department_id=d and q.user_id=u and q.apparatus_id=a.id
 left join public.profiles p on p.id=q.updated_by
 where a.department_id=d and (a.status is distinct from 'Retired' or q.apparatus_id is not null)
 ),'[]'::jsonb));
end $$;

create or replace function public.rj528y_save(d uuid,u uuid,a uuid,s text,k text,earned date,expires date,n text,expected timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare old public.rj_apparatus_qualifications%rowtype; unit_status text;
begin
 if public.rj528y_manage(d,u) is distinct from true then raise exception 'Authorized qualifications officer required; independent review required for own record' using errcode='42501';end if;
 -- Serialize edits to a unit and validate department ownership on the server.
 select x.status into unit_status from public.rj_apparatus x where x.id=a and x.department_id=d for update;
 if not found then raise exception 'Apparatus unavailable';end if;
 if unit_status='Retired' then raise exception 'Retired apparatus cannot be edited';end if;
 if s is null or s not in ('training','qualified','revoked') or k is null or k not in ('drive','operate','both') then raise exception 'Choose a valid status and scope';end if;
 if s='qualified' and earned is null then raise exception 'Enter qualification date';end if;
 if earned>current_date or (expires is not null and (earned is null or expires<earned)) then raise exception 'Check qualification and expiration dates';end if;
 if char_length(coalesce(n,''))>2000 then raise exception 'Notes too long';end if;
 if u=auth.uid() and length(btrim(coalesce(n,'')))=0 then raise exception 'Beta self-review requires a note documenting evidence';end if;
 select * into old from public.rj_apparatus_qualifications q where q.department_id=d and q.user_id=u and q.apparatus_id=a;
 if old.updated_at is distinct from expected then raise exception 'Record changed; reopen and review before saving';end if;
 insert into public.rj_apparatus_qualifications(department_id,user_id,apparatus_id,status,scope,qualified_on,expires_on,notes,updated_by)
 values(d,u,a,s,k,earned,expires,btrim(coalesce(n,'')),auth.uid())
 on conflict(department_id,user_id,apparatus_id) do update set status=excluded.status,scope=excluded.scope,
 qualified_on=excluded.qualified_on,expires_on=excluded.expires_on,notes=excluded.notes,updated_by=excluded.updated_by,updated_at=clock_timestamp();
 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'apparatus qualification updated',jsonb_build_object('member_id',u,'apparatus_id',a,'previous_status',old.status,'previous_scope',old.scope,'previous_qualified_on',old.qualified_on,'previous_expires_on',old.expires_on,'previous_notes',old.notes,'status',s,'scope',k,'qualified_on',earned,'expires_on',expires,'notes',coalesce(n,''),'self_review',u=auth.uid()));
end $$;
revoke all on function public.rj528y_access(uuid,uuid),public.rj528y_manage(uuid,uuid),public.rj528y_list(uuid,uuid),public.rj528y_save(uuid,uuid,uuid,text,text,date,date,text,timestamptz) from public,anon,authenticated;
grant execute on function public.rj528y_list(uuid,uuid),public.rj528y_save(uuid,uuid,uuid,text,text,date,date,text,timestamptz) to authenticated;
notify pgrst,'reload schema';
commit;
