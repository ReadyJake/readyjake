begin;
-- Additional department-defined ranks; primary membership rank remains unchanged.
create table public.rj_additional_ranks (
 department_id uuid not null references public.departments(id),
 user_id uuid not null references public.profiles(id),
 rank_id uuid not null references public.ranks(id),
 primary key(department_id,user_id,rank_id)
);
alter table public.rj_additional_ranks enable row level security;
revoke all on public.rj_additional_ranks from public,anon,authenticated;
create function public.rj_extra_ranks(d uuid) returns table(user_id uuid,rank_id uuid,rank_name text)
language sql stable security definer set search_path='' as $$
 select x.user_id,x.rank_id,r.name from public.rj_additional_ranks x
 join public.ranks r on r.id=x.rank_id and r.department_id=x.department_id
 join public.memberships m on m.department_id=x.department_id and m.user_id=x.user_id and m.status='active'
 join public.departments t on t.id=x.department_id and t.verified and t.archived_at is null
 where x.department_id=d and public.is_member(d) and (x.user_id=auth.uid() or public.is_admin(d) or public.rj_module(d,'personnel') or public.rj_module(d,'communications')) order by r.sort_order,r.name
$$;
create function public.rj_set_extra_rank(d uuid,u uuid,r uuid,enabled boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin(d) or enabled is null or not exists(select 1 from public.departments where id=d and verified and archived_at is null) then raise exception 'Not authorized'; end if;
 perform 1 from public.memberships where department_id=d and user_id=u and status='active' for update;
 if not found or not exists(select 1 from public.ranks where id=r and department_id=d and (not enabled or not archived)) then raise exception 'Invalid member or rank'; end if;
 if enabled then insert into public.rj_additional_ranks values(d,u,r) on conflict do nothing; else delete from public.rj_additional_ranks where department_id=d and user_id=u and rank_id=r; end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'additional rank changed',jsonb_build_object('member',u,'rank',r,'enabled',enabled));
end $$;
-- Private administrator responses to an existing member reply.
create table public.rj_admin_responses(id uuid primary key default gen_random_uuid(),reply_id uuid not null references public.rj_notice_replies(id),user_id uuid not null references public.profiles(id),body text not null check(length(trim(body)) between 1 and 4000),created_at timestamptz not null default now());
create table public.rj_message_reads(user_id uuid not null references public.profiles(id),kind text not null check(kind in ('message','reply','response')),item_id uuid not null,read_at timestamptz not null default now(),primary key(user_id,kind,item_id));
alter table public.rj_admin_responses enable row level security;
alter table public.rj_message_reads enable row level security;
revoke all on public.rj_admin_responses,public.rj_message_reads from public,anon,authenticated;
grant select on public.rj_admin_responses,public.rj_message_reads to authenticated;
create policy rj_response_read on public.rj_admin_responses for select to authenticated using(exists(select 1 from public.rj_notice_replies r where r.id=reply_id and public.rj_notice_access(r.notice_id,false) and (r.user_id=auth.uid() or public.rj_notice_access(r.notice_id,true))));
create policy rj_reads_own on public.rj_message_reads for select to authenticated using(user_id=auth.uid());
create function public.rj_admin_respond(r uuid,b text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.rj_notice_replies x join public.rj_announcements n on n.id=x.notice_id where x.id=r and not n.archived and public.rj_notice_access(n.id,true) and public.rj_active_member(n.department_id,x.user_id)) then raise exception 'Reply unavailable'; end if;
 insert into public.rj_admin_responses(reply_id,user_id,body) values(r,auth.uid(),trim(b));
end $$;
-- Return only items that the current caller is entitled to receive.
create function public.rj_inbox_items(d uuid) returns table(kind text,item_id uuid,notice_id uuid) language sql stable security definer set search_path='' as $$
 select 'message'::text,n.id,n.id from public.rj_announcements n where n.department_id=d and not n.archived and not n.critical and n.created_by<>auth.uid() and public.rj_message_is_recipient(n.id)
 union all select 'reply',r.id,n.id from public.rj_notice_replies r join public.rj_announcements n on n.id=r.notice_id where n.department_id=d and not n.archived and r.user_id<>auth.uid() and public.rj_notice_access(n.id,true)
 union all select 'response',s.id,n.id from public.rj_admin_responses s join public.rj_notice_replies r on r.id=s.reply_id join public.rj_announcements n on n.id=r.notice_id where n.department_id=d and not n.archived and r.user_id=auth.uid() and s.user_id<>auth.uid() and public.rj_notice_access(n.id,false)
$$;
create function public.rj_unread_items(d uuid) returns table(kind text,item_id uuid,notice_id uuid) language sql stable security definer set search_path='' as $$
 select i.kind,i.item_id,i.notice_id from public.rj_inbox_items(d) i where not exists(select 1 from public.rj_message_reads r where r.user_id=auth.uid() and r.kind=i.kind and r.item_id=i.item_id)
$$;
create function public.rj_read_items(d uuid,k text,items uuid[]) returns void language sql security definer set search_path='' as $$
 insert into public.rj_message_reads(user_id,kind,item_id) select auth.uid(),i.kind,i.item_id from public.rj_inbox_items(d) i where i.kind=k and i.item_id=any(items) on conflict do nothing
$$;
revoke all on function public.rj_extra_ranks(uuid),public.rj_set_extra_rank(uuid,uuid,uuid,boolean),public.rj_admin_respond(uuid,text),public.rj_inbox_items(uuid),public.rj_unread_items(uuid),public.rj_read_items(uuid,text,uuid[]) from public,anon,authenticated;
grant execute on function public.rj_extra_ranks(uuid),public.rj_set_extra_rank(uuid,uuid,uuid,boolean),public.rj_admin_respond(uuid,text),public.rj_unread_items(uuid),public.rj_read_items(uuid,text,uuid[]) to authenticated;
commit;
