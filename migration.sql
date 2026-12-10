begin;
-- Existing announcements retain their department-wide audience.
alter table public.rj_announcements add column targeted boolean not null default false;
create table public.rj_notice_recipients (
 notice_id uuid not null references public.rj_announcements(id),
 user_id uuid not null references public.profiles(id),
 primary key(notice_id,user_id)
);
create table public.rj_notice_replies (
 id uuid primary key default gen_random_uuid(),
 notice_id uuid not null references public.rj_announcements(id),
 user_id uuid not null references public.profiles(id),
 body text not null check(length(trim(body)) between 1 and 4000),
 created_at timestamptz not null default now()
);
alter table public.rj_notice_recipients enable row level security;
alter table public.rj_notice_replies enable row level security;
revoke all on public.rj_notice_recipients,public.rj_notice_replies from public,anon,authenticated;
grant select on public.rj_notice_replies to authenticated;
create or replace function public.rj_notice_access(a uuid,manage boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rj_announcements n where n.id=a
 and public.rj_module(n.department_id,'communications') and public.is_member(n.department_id)
 and (public.is_admin(n.department_id) or (not manage and not n.archived and
 (not n.targeted or exists(select 1 from public.rj_notice_recipients r where r.notice_id=a and r.user_id=auth.uid())))))
$$;
create function public.rj_message_roster(d uuid)
returns table(user_id uuid,display_name text,rank_name text,officer boolean)
language sql stable security definer set search_path='' as $$
 select m.user_id,p.display_name,coalesce(r.name,''),
 (m.role='admin' or exists(select 1 from public.rj_officer_permissions o where o.department_id=d and o.user_id=m.user_id))
 from public.memberships m join public.profiles p on p.id=m.user_id
 left join public.ranks r on r.id=m.rank_id and r.department_id=d
 where m.department_id=d and m.status='active' and public.is_admin(d) and public.rj_module(d,'communications')
 order by p.display_name
$$;
create function public.rj_publish_message(d uuid,t text,b text,c boolean,people uuid[])
returns uuid language plpgsql security definer set search_path='' as $$
declare a uuid;
begin
 if not public.is_admin(d) or not public.rj_module(d,'communications') or c is null or coalesce(cardinality(people),0)=0 then raise exception 'Select recipients'; end if;
 if exists(select 1 from unnest(people) as p(uid) where not exists(select 1 from public.memberships m where m.department_id=d and m.user_id=p.uid and m.status='active')) then raise exception 'Invalid recipient'; end if;
 insert into public.rj_announcements(department_id,title,body,critical,created_by,targeted) values(d,trim(t),trim(b),c,auth.uid(),true) returning id into a;
 insert into public.rj_notice_recipients select distinct a,uid from unnest(people) as p(uid);
 return a;
end $$;
create function public.rj_message_recipients(a uuid)
returns table(user_id uuid,display_name text,acknowledged_at timestamptz)
language sql stable security definer set search_path='' as $$
 select p.id,p.display_name,k.acknowledged_at from public.rj_announcements n
 join public.profiles p on (case when n.targeted then exists(select 1 from public.rj_notice_recipients r where r.notice_id=a and r.user_id=p.id) else exists(select 1 from public.memberships m where m.department_id=n.department_id and m.user_id=p.id and m.status='active') end)
 left join public.rj_notice_ack k on k.notice_id=a and k.user_id=p.id
 where n.id=a and public.rj_notice_access(a,true) order by p.display_name
$$;
create function public.rj_message_is_recipient(a uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rj_announcements n where n.id=a and public.rj_notice_access(a,false) and (not n.targeted or exists(select 1 from public.rj_notice_recipients r where r.notice_id=a and r.user_id=auth.uid())))
$$;
create or replace function public.rj_acknowledge(a uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.rj_message_is_recipient(a) or not exists(select 1 from public.rj_announcements where id=a and critical and not archived) then raise exception 'Notice unavailable'; end if;
 insert into public.rj_notice_ack(notice_id,user_id) values(a,auth.uid()) on conflict do nothing;
end $$;
create policy rj_reply_read on public.rj_notice_replies for select to authenticated using(public.rj_notice_access(notice_id,false) and (user_id=auth.uid() or public.rj_notice_access(notice_id,true)));
create function public.rj_message_reply(a uuid,b text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.rj_message_is_recipient(a) or not exists(select 1 from public.rj_announcements where id=a and not archived) then raise exception 'Message unavailable'; end if;
 insert into public.rj_notice_replies(notice_id,user_id,body) values(a,auth.uid(),trim(b));
end $$;
revoke all on function public.rj_message_roster(uuid),public.rj_publish_message(uuid,text,text,boolean,uuid[]),public.rj_message_recipients(uuid),public.rj_message_is_recipient(uuid),public.rj_message_reply(uuid,text) from public,anon,authenticated;
grant execute on function public.rj_message_roster(uuid),public.rj_publish_message(uuid,text,text,boolean,uuid[]),public.rj_message_recipients(uuid),public.rj_message_is_recipient(uuid),public.rj_message_reply(uuid,text) to authenticated;
-- Keep the notification count restricted to actual recipients, including administrators.
create function public.rj_message_pending(d uuid)
returns bigint language sql stable security definer set search_path='' as $$
 select count(*) from public.rj_announcements n where n.department_id=d and n.critical and not n.archived and public.rj_message_is_recipient(n.id) and not exists(select 1 from public.rj_notice_ack k where k.notice_id=n.id and k.user_id=auth.uid())
$$;
revoke all on function public.rj_message_pending(uuid) from public,anon,authenticated;
grant execute on function public.rj_message_pending(uuid) to authenticated;
commit;
