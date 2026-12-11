begin;
alter table public.rj_officer_permissions drop constraint rj_officer_permissions_permission_check;
alter table public.rj_officer_permissions add constraint rj_officer_permissions_permission_check check(permission in ('training','events','attendance','qualifications','equipment','treasurer','secretary','station','network'));
create or replace function public.rj_set_permission(d uuid,u uuid,k text,enabled boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin(d) or enabled is null or k is null or k not in ('training','events','attendance','qualifications','equipment','treasurer','secretary','station','network') or not exists(select 1 from public.memberships where department_id=d and user_id=u and status='active') then raise exception 'Not authorized or invalid member/permission'; end if;
 if enabled then insert into public.rj_officer_permissions values(d,u,k) on conflict do nothing; else delete from public.rj_officer_permissions where department_id=d and user_id=u and permission=k; end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'officer permission changed',jsonb_build_object('member',u,'permission',k,'enabled',enabled));
end $$;

-- Network eligibility is explicitly delegated, not inferred from rank text.
create function public.rj_network_officer(d uuid,u uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.memberships m join public.departments t on t.id=m.department_id where m.department_id=d and m.user_id=u and m.status='active' and t.verified and t.archived_at is null and (m.role='admin' or exists(select 1 from public.rj_officer_permissions p where p.department_id=d and p.user_id=u and p.permission='network')));
$$;
create table public.rj_network_threads(id uuid primary key default gen_random_uuid(), subject text not null check(length(trim(subject)) between 1 and 200), created_at timestamptz not null default now());
create table public.rj_network_people(thread_id uuid references public.rj_network_threads(id),department_id uuid not null references public.departments(id),user_id uuid not null references public.profiles(id),primary key(thread_id,user_id));
create table public.rj_network_messages(id uuid primary key default gen_random_uuid(),thread_id uuid not null references public.rj_network_threads(id),sender uuid not null references public.profiles(id),body text not null check(length(trim(body)) between 1 and 4000),created_at timestamptz not null default now(),foreign key(thread_id,sender) references public.rj_network_people(thread_id,user_id));
create table public.rj_network_reads(message_id uuid references public.rj_network_messages(id),user_id uuid references public.profiles(id),primary key(message_id,user_id));
alter table public.rj_network_threads enable row level security;
alter table public.rj_network_people enable row level security;
alter table public.rj_network_messages enable row level security;
alter table public.rj_network_reads enable row level security;
revoke all on public.rj_network_threads,public.rj_network_people,public.rj_network_messages,public.rj_network_reads from public,anon,authenticated;
create index on public.rj_network_people(user_id,department_id);
create index on public.rj_network_messages(thread_id,created_at);
create function public.rj_network_directory(d uuid,q text,local_only boolean) returns table(user_id uuid,department_id uuid,display_name text,department_name text,state text,district text,titles text) language plpgsql stable security definer set search_path='' as $$
begin
 if not public.rj_network_officer(d,auth.uid()) then raise exception 'Not authorized'; end if;
 return query select m.user_id,m.department_id,p.display_name,t.name,t.state,t.district_key,concat_ws(' · ',r.name,extra.names) from public.memberships m join public.departments t on t.id=m.department_id join public.profiles p on p.id=m.user_id left join public.ranks r on r.id=m.rank_id and not r.archived left join lateral (select string_agg(distinct rr.name,' · ') names from public.rj_additional_ranks x join public.ranks rr on rr.id=x.rank_id and rr.department_id=x.department_id and not rr.archived where x.department_id=m.department_id and x.user_id=m.user_id and x.rank_id is distinct from m.rank_id) extra on true where m.user_id<>auth.uid() and public.rj_network_officer(m.department_id,m.user_id) and (not coalesce(local_only,false) or m.department_id=d) and (trim(coalesce(q,''))='' or strpos(lower(concat_ws(' ',p.display_name,t.name,t.state,t.district_key,r.name,extra.names)),lower(trim(q)))>0) order by p.display_name,t.name limit 100;
end $$;
create function public.rj_network_create(d uuid,t text,b text,people jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid; x record; n integer;
begin
 if not public.rj_network_officer(d,auth.uid()) then raise exception 'Not authorized'; end if;
 if jsonb_typeof(people) is distinct from 'array' then raise exception 'Invalid recipients'; end if;
 n:=jsonb_array_length(people); if n not between 1 and 30 then raise exception 'Select 1–30 officers'; end if;
 insert into public.rj_network_threads(subject) values(trim(t)) returning id into k;
 insert into public.rj_network_people values(k,d,auth.uid());
 for x in select * from jsonb_to_recordset(people) as a(user_id uuid,department_id uuid) loop
 if x.user_id=auth.uid() or not public.rj_network_officer(x.department_id,x.user_id) then raise exception 'Recipient unavailable'; end if;
 insert into public.rj_network_people values(k,x.department_id,x.user_id);
 end loop;
 insert into public.rj_network_messages(thread_id,sender,body) values(k,auth.uid(),trim(b)); return k;
end $$;
create function public.rj_network_access(k uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.rj_network_people p where p.thread_id=k and p.user_id=auth.uid() and public.rj_network_officer(p.department_id,p.user_id)); $$;
create function public.rj_network_reply(k uuid,b text) returns void language plpgsql security definer set search_path='' as $$ begin if not public.rj_network_access(k) then raise exception 'Conversation unavailable'; end if; insert into public.rj_network_messages(thread_id,sender,body) values(k,auth.uid(),trim(b)); end $$;
-- Inbox spans all of the caller's authorized officer affiliations.
create function public.rj_network_inbox() returns table(thread_id uuid,subject text,participants text,last_at timestamptz,blue bigint,green bigint) language sql stable security definer set search_path='' as $$
 select t.id,t.subject,(select string_agg(p.display_name||' · '||d.name,', ' order by p.display_name) from public.rj_network_people x join public.profiles p on p.id=x.user_id join public.departments d on d.id=x.department_id where x.thread_id=t.id and x.user_id<>auth.uid()),max(m.created_at),count(*) filter(where m.sender<>auth.uid() and r.message_id is null and m.id=first_msg.id),count(*) filter(where m.sender<>auth.uid() and r.message_id is null and m.id<>first_msg.id) from public.rj_network_threads t join public.rj_network_messages m on m.thread_id=t.id cross join lateral (select a.id from public.rj_network_messages a where a.thread_id=t.id order by a.created_at,a.id limit 1) first_msg left join public.rj_network_reads r on r.message_id=m.id and r.user_id=auth.uid() where public.rj_network_access(t.id) group by t.id order by max(m.created_at) desc;
$$;
create function public.rj_network_history(k uuid) returns table(message_id uuid,sender uuid,display_name text,department_name text,body text,created_at timestamptz) language plpgsql stable security definer set search_path='' as $$ begin if not public.rj_network_access(k) then raise exception 'Conversation unavailable'; end if; return query select m.id,m.sender,p.display_name,d.name,m.body,m.created_at from public.rj_network_messages m join public.rj_network_people x on x.thread_id=m.thread_id and x.user_id=m.sender join public.profiles p on p.id=m.sender join public.departments d on d.id=x.department_id where m.thread_id=k order by m.created_at,m.id; end $$;
create function public.rj_network_read(k uuid,ids uuid[]) returns void language plpgsql security definer set search_path='' as $$ begin if not public.rj_network_access(k) then raise exception 'Conversation unavailable'; end if; insert into public.rj_network_reads select m.id,auth.uid() from public.rj_network_messages m where m.thread_id=k and m.id=any(ids) and m.sender<>auth.uid() on conflict do nothing; end $$;
revoke all on function public.rj_network_officer(uuid,uuid),public.rj_network_access(uuid),public.rj_network_directory(uuid,text,boolean),public.rj_network_create(uuid,text,text,jsonb),public.rj_network_reply(uuid,text),public.rj_network_inbox(),public.rj_network_history(uuid),public.rj_network_read(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.rj_network_directory(uuid,text,boolean),public.rj_network_create(uuid,text,text,jsonb),public.rj_network_reply(uuid,text),public.rj_network_inbox(),public.rj_network_history(uuid),public.rj_network_read(uuid,uuid[]) to authenticated;
commit;
