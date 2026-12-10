begin;
create table public.rj_ppe_sizes (
 user_id uuid primary key references public.profiles(id),
 helmet text not null default '',
 jacket text not null default '',
 pants text not null default '',
 boots text not null default '',
 gloves text not null default '',
 facepiece text not null default '',
 updated_at timestamptz not null default now(),
 check (greatest(length(helmet),length(jacket),length(pants),length(boots),length(gloves),length(facepiece)) <= 100)
);
create table public.rj_member_assignments (
 department_id uuid not null,
 user_id uuid not null,
 assignment text not null check(length(trim(assignment)) between 1 and 100),
 primary key(department_id,user_id,assignment),
 foreign key(department_id,user_id) references public.memberships(department_id,user_id)
);
create table public.rj_issued_equipment (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null,
 user_id uuid not null,
 item text not null check(length(trim(item)) between 1 and 150),
 asset_number text not null default '',
 size text not null default '',
 issued_on date,
 replacement_on date,
 returned_on date,
 foreign key(department_id,user_id) references public.memberships(department_id,user_id),
 check (returned_on is null or issued_on is null or returned_on>=issued_on)
);
alter table public.rj_ppe_sizes enable row level security;
alter table public.rj_member_assignments enable row level security;
alter table public.rj_issued_equipment enable row level security;
revoke all on public.rj_ppe_sizes,public.rj_member_assignments,public.rj_issued_equipment from public,anon,authenticated;
grant select,insert,update on public.rj_ppe_sizes to authenticated;
grant select,insert,delete on public.rj_member_assignments to authenticated;
grant select,insert,update on public.rj_issued_equipment to authenticated;
create policy rj_sizes_read on public.rj_ppe_sizes for select to authenticated using (
 user_id=auth.uid() or exists(select 1 from public.memberships m where m.user_id=rj_ppe_sizes.user_id and m.status='active' and public.is_admin(m.department_id) and public.rj_module(m.department_id,'personnel'))
);
create policy rj_sizes_insert on public.rj_ppe_sizes for insert to authenticated with check(user_id=auth.uid());
create policy rj_sizes_update on public.rj_ppe_sizes for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy rj_assignments_read on public.rj_member_assignments for select to authenticated using(user_id=auth.uid() or (public.is_admin(department_id) and public.rj_module(department_id,'personnel')));
create policy rj_assignments_insert on public.rj_member_assignments for insert to authenticated with check(public.is_admin(department_id) and public.rj_module(department_id,'personnel') and exists(select 1 from public.memberships m where m.department_id=rj_member_assignments.department_id and m.user_id=rj_member_assignments.user_id and m.status='active'));
create policy rj_assignments_delete on public.rj_member_assignments for delete to authenticated using(public.is_admin(department_id) and public.rj_module(department_id,'personnel'));
create policy rj_issued_read on public.rj_issued_equipment for select to authenticated using(user_id=auth.uid() or (public.is_admin(department_id) and public.rj_module(department_id,'personnel')));
create policy rj_issued_insert on public.rj_issued_equipment for insert to authenticated with check(public.is_admin(department_id) and public.rj_module(department_id,'personnel') and exists(select 1 from public.memberships m where m.department_id=rj_issued_equipment.department_id and m.user_id=rj_issued_equipment.user_id and m.status='active'));
create policy rj_issued_update on public.rj_issued_equipment for update to authenticated using(public.is_admin(department_id) and public.rj_module(department_id,'personnel')) with check(public.is_admin(department_id) and public.rj_module(department_id,'personnel'));
-- Keep equipment ownership immutable through the client.
revoke update on public.rj_issued_equipment from authenticated;
grant update(item,asset_number,size,issued_on,replacement_on,returned_on) on public.rj_issued_equipment to authenticated;
create trigger rj_issued_audit after insert or update on public.rj_issued_equipment for each row execute function public.log_change();
create trigger rj_assignment_audit after insert on public.rj_member_assignments for each row execute function public.log_change();
create function public.rj_personnel_roster(d uuid)
returns table(user_id uuid, display_name text, rank_name text)
language sql stable security definer set search_path='' as $$
 select m.user_id,p.display_name,r.name from public.memberships m
 join public.profiles p on p.id=m.user_id
 left join public.ranks r on r.id=m.rank_id and r.department_id=m.department_id
 where m.department_id=d and m.status='active' and public.is_member(d) and public.rj_module(d,'personnel')
 order by r.sort_order nulls last,p.display_name
$$;
revoke all on function public.rj_personnel_roster(uuid) from public,anon,authenticated;
grant execute on function public.rj_personnel_roster(uuid) to authenticated;
commit;
