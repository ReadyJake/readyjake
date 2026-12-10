begin;
alter table public.modules drop constraint modules_module_check;
alter table public.modules add constraint modules_module_check check(module in ('personnel','training_calendar','training_records','district_calendar','inventory','expiration_tracking','apparatus','inspections','preplans','documents','communications','maintenance','reports','attendance','calls','treasurer','minutes'));
alter table public.rj_officer_permissions drop constraint rj_officer_permissions_permission_check;
alter table public.rj_officer_permissions add constraint rj_officer_permissions_permission_check check(permission in ('training','events','attendance','qualifications','equipment','treasurer','secretary'));
create or replace function public.rj_set_permission(d uuid,u uuid,k text,enabled boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin(d) or enabled is null or k is null or k not in ('training','events','attendance','qualifications','equipment','treasurer','secretary') or not exists(select 1 from public.memberships where department_id=d and user_id=u and status='active') then raise exception 'Not authorized or invalid member/permission'; end if;
 if enabled then insert into public.rj_officer_permissions values(d,u,k) on conflict do nothing; else delete from public.rj_officer_permissions where department_id=d and user_id=u and permission=k; end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'officer permission changed',jsonb_build_object('member',u,'permission',k,'enabled',enabled));
end $$;
create table public.rj_treasurer_reports (
 id uuid primary key default gen_random_uuid(), department_id uuid not null references public.departments(id),
 period_start date not null, period_end date not null check(period_end>=period_start),
 opening numeric(14,2) not null, income numeric(14,2) not null check(income>=0), expenses numeric(14,2) not null check(expenses>=0), closing numeric(15,2) generated always as (opening+income-expenses) stored,
 notes text not null default '' check(length(notes)<=4000), published boolean not null default false, created_by uuid not null references public.profiles(id), updated_at timestamptz not null default now()
);
alter table public.rj_treasurer_reports enable row level security;
revoke all on public.rj_treasurer_reports from public,anon,authenticated;
grant select on public.rj_treasurer_reports to authenticated;
create policy rj_treasurer_read on public.rj_treasurer_reports for select to authenticated using(public.is_member(department_id) and public.rj_module(department_id,'treasurer') and (published or public.rj_can(department_id,'treasurer')));
create function public.rj_save_treasurer(d uuid,r uuid,a date,b date,o numeric,i numeric,e numeric,n text,publish boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not public.rj_can(d,'treasurer') or not public.rj_module(d,'treasurer') or publish is null then raise exception 'Not authorized'; end if;
 if r is null then
 insert into public.rj_treasurer_reports(department_id,period_start,period_end,opening,income,expenses,notes,published,created_by) values(d,a,b,o,i,e,coalesce(n,''),publish,auth.uid()) returning id into result;
 else
 update public.rj_treasurer_reports set period_start=a,period_end=b,opening=o,income=i,expenses=e,notes=coalesce(n,''),published=publish,updated_at=now() where id=r and department_id=d and not published returning id into result;
 if not found then raise exception 'Draft unavailable or already published'; end if;
 end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'treasurer report saved',jsonb_build_object('report',result,'published',publish));
 return result;
end $$;
revoke all on function public.rj_save_treasurer(uuid,uuid,date,date,numeric,numeric,numeric,text,boolean) from public,anon,authenticated;
grant execute on function public.rj_save_treasurer(uuid,uuid,date,date,numeric,numeric,numeric,text,boolean) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('rj-minutes','rj-minutes',false,10485760,array['application/pdf']) on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create function public.rj_minutes_access(p text,manage boolean) returns boolean language plpgsql stable security definer set search_path='' as $$
declare d uuid; parts text[]:=string_to_array(p,'/');
begin
 if auth.uid() is null or cardinality(parts)<>2 or parts[2]!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9a-f-]{36}_[A-Za-z0-9_.-]{1,100}$' then return false; end if;
 begin d:=parts[1]::uuid; exception when invalid_text_representation then return false; end;
 return public.is_member(d) and public.rj_module(d,'minutes') and (not manage or public.rj_can(d,'secretary'));
end $$;
revoke all on function public.rj_minutes_access(text,boolean) from public,anon,authenticated;
grant execute on function public.rj_minutes_access(text,boolean) to authenticated;
create policy rj_minutes_read on storage.objects for select to authenticated using(bucket_id='rj-minutes' and public.rj_minutes_access(name,false));
create policy rj_minutes_insert on storage.objects for insert to authenticated with check(bucket_id='rj-minutes' and public.rj_minutes_access(name,true));
-- Only founder-owned test departments with no other members or operational records.
-- Foreign key restrictions cause the entire operation to fail if records remain.
create function public.rj_delete_test_department(d uuid,confirmation text) returns void language plpgsql security definer set search_path='' as $$
declare x public.departments%rowtype;
begin
 if not public.rj_is_founder() then raise exception 'Not authorized'; end if;
 select * into x from public.departments where id=d for update;
 if not found or confirmation is distinct from x.name then raise exception 'Department name does not match'; end if;
 if not exists(select 1 from public.department_applications where department_id=d and applicant=auth.uid() and status='approved') or exists(select 1 from public.memberships where department_id=d and user_id<>auth.uid()) then raise exception 'Only founder-created test departments with no other members may be deleted'; end if;
 if exists(select 1 from storage.objects where bucket_id in ('rj-minutes','rj-documents') and split_part(name,'/',1)=d::text) or exists(select 1 from public.rj_training_events where d=any(invited_departments) or department_id=d) or exists(select 1 from public.rj_training_rsvp where representing_department=d) then raise exception 'Department has records or invitations; archive instead'; end if;
 -- Preserve all operational records by refusing deletion when any dependent data exists.
 if exists(select 1 from public.audit_log where department_id=d and action not in ('department application approved','modules INSERT','modules UPDATE','ranks INSERT','ranks UPDATE','cert_types INSERT','cert_types UPDATE','department archived','department restored','district assigned','officer permission changed')) then raise exception 'Department has activity history; archive instead'; end if;
 delete from public.rj_officer_permissions where department_id=d;
 delete from public.memberships where department_id=d;
 delete from public.ranks where department_id=d;
 delete from public.cert_types where department_id=d;
 delete from public.modules where department_id=d;
 delete from public.department_applications where department_id=d;
 delete from public.audit_log where department_id=d;
 delete from public.departments where id=d;
 exception when foreign_key_violation then raise exception 'Department has dependent records; archive instead';
end $$;
revoke all on function public.rj_delete_test_department(uuid,text) from public,anon,authenticated;
grant execute on function public.rj_delete_test_department(uuid,text) to authenticated;
commit;
