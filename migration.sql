begin;
-- Restore the exact column privileges required by the training scheduler.
grant insert (department_id,created_by,title,starts_at,location,planned_minutes,description,max_participants) on public.rj_training_events to authenticated;
-- Keep the officer/department RLS boundary explicit.
alter table public.rj_training_events enable row level security;
drop policy if exists rj_event_insert on public.rj_training_events;
create policy rj_event_insert on public.rj_training_events for insert to authenticated with check(public.rj_can(department_id,'training') and public.rj_module(department_id,'training_calendar') and created_by=auth.uid());

create table public.rj_beta_testers (
 user_id uuid primary key references auth.users(id) on delete cascade,
 marked_at timestamptz not null default now()
);
create table public.rj_founder_audit (
 id bigint generated always as identity primary key,
 actor uuid not null, target uuid not null, action text not null,
 created_at timestamptz not null default now()
);
alter table public.rj_beta_testers enable row level security;
alter table public.rj_founder_audit enable row level security;
revoke all on public.rj_beta_testers,public.rj_founder_audit from public,anon,authenticated;
create function public.rj_founder_members() returns table(id uuid,display_name text,email text,registered_at timestamptz,beta boolean,protected boolean,departments jsonb)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.rj_is_founder() then raise exception 'Not authorized'; end if;
 return query select u.id,coalesce(p.display_name,'(Profile incomplete)'),u.email::text,u.created_at,
 exists(select 1 from public.rj_beta_testers b where b.user_id=u.id),
 exists(select 1 from public.platform_founders f where f.user_id=u.id),
 coalesce((select jsonb_agg(jsonb_build_object('name',d.name,'status',m.status,'role',m.role) order by d.name) from public.memberships m join public.departments d on d.id=m.department_id where m.user_id=u.id),'[]'::jsonb)
 from auth.users u left join public.profiles p on p.id=u.id order by u.created_at desc;
end $$;
create function public.rj_founder_mark_beta(u uuid,b boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.rj_is_founder() or b is null or u=auth.uid() or exists(select 1 from public.platform_founders f where f.user_id=u) then raise exception 'Not authorized or protected account'; end if;
 perform 1 from auth.users where id=u for update;
 if not found then raise exception 'Account unavailable'; end if;
 if b then insert into public.rj_beta_testers(user_id) values(u) on conflict do nothing;
 else delete from public.rj_beta_testers where user_id=u; end if;
 insert into public.rj_founder_audit(actor,target,action) values(auth.uid(),u,case when b then 'Marked beta tester' else 'Removed beta designation' end);
end $$;
create function public.rj_founder_delete_beta(u uuid,confirmation text) returns void
language plpgsql security definer set search_path='' as $$
declare x auth.users%rowtype; c record; hit boolean;
begin
 if not public.rj_is_founder() or u=auth.uid() or exists(select 1 from public.platform_founders f where f.user_id=u) then raise exception 'Not authorized or protected account'; end if;
 select * into x from auth.users where id=u for update;
 if not found or x.email is null or confirmation is distinct from x.email then raise exception 'Exact account email required'; end if;
 if not exists(select 1 from public.rj_beta_testers b where b.user_id=u) then raise exception 'Mark the account as a beta tester first'; end if;
 perform 1 from public.profiles where id=u for update;
 if exists(select 1 from public.memberships where user_id=u and role='admin' and status='active') then raise exception 'Remove or transfer active department administrator roles first'; end if;
 -- Conservatively block deletion if any operational table contains this user's UUID.
 -- Memberships and officer permissions are configuration, not historical records.
 for c in select n.nspname as schema_name,t.relname as table_name,a.attname as column_name,a.atttypid as type_id
 from pg_catalog.pg_class t join pg_catalog.pg_namespace n on n.oid=t.relnamespace join pg_catalog.pg_attribute a on a.attrelid=t.oid
 where n.nspname='public' and t.relkind in ('r','p') and a.attnum>0 and not a.attisdropped
 and a.atttypid in ('uuid'::regtype,'uuid[]'::regtype)
 and t.relname not in ('profiles','memberships','rj_officer_permissions','rj_beta_testers','rj_founder_audit')
 loop
 execute format('select exists(select 1 from %I.%I where %s)',c.schema_name,c.table_name,case when c.type_id='uuid[]'::regtype then format('$1=any(%I)',c.column_name) else format('%I=$1',c.column_name) end) into hit using u;
 if hit then raise exception 'Account has dependent records in %; retain the account and revoke memberships instead',c.table_name; end if;
 end loop;
 if exists(select 1 from storage.objects o where to_jsonb(o)->>'owner_id'=u::text or to_jsonb(o)->>'owner'=u::text) then raise exception 'Account owns stored files; retain the account'; end if;
 delete from public.rj_officer_permissions where user_id=u;
 delete from public.memberships where user_id=u;
 delete from public.profiles where id=u;
 delete from auth.users where id=u;
 insert into public.rj_founder_audit(actor,target,action) values(auth.uid(),u,'Deleted empty beta test account');
 exception when foreign_key_violation then raise exception 'Account has dependent records; deletion blocked';
end $$;
create function public.rj_founder_activity() returns table(action text,target uuid,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.rj_is_founder() then raise exception 'Not authorized'; end if;
 return query select a.action,a.target,a.created_at from public.rj_founder_audit a order by a.created_at desc limit 100;
end $$;
revoke all on function public.rj_founder_members(),public.rj_founder_mark_beta(uuid,boolean),public.rj_founder_delete_beta(uuid,text),public.rj_founder_activity() from public,anon,authenticated;
grant execute on function public.rj_founder_members(),public.rj_founder_mark_beta(uuid,boolean),public.rj_founder_delete_beta(uuid,text),public.rj_founder_activity() to authenticated;
commit;
