begin;
create table public.rj_announcements (
 id uuid primary key default gen_random_uuid(), department_id uuid not null references public.departments(id),
 title text not null check(length(trim(title)) between 1 and 150), body text not null check(length(trim(body)) between 1 and 4000),
 critical boolean not null default false, archived boolean not null default false,
 created_by uuid not null references public.profiles(id), created_at timestamptz not null default now()
);
create table public.rj_notice_ack (
 notice_id uuid not null references public.rj_announcements(id), user_id uuid not null references public.profiles(id),
 acknowledged_at timestamptz not null default now(), primary key(notice_id,user_id)
);
create function public.rj_notice_access(a uuid,manage boolean) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rj_announcements n where n.id=a and public.rj_module(n.department_id,'communications') and public.is_member(n.department_id) and (not manage or public.is_admin(n.department_id)) and (not n.archived or public.is_admin(n.department_id)))
$$;
alter table public.rj_announcements enable row level security;
alter table public.rj_notice_ack enable row level security;
revoke all on public.rj_announcements,public.rj_notice_ack from public,anon,authenticated;
grant select on public.rj_announcements,public.rj_notice_ack to authenticated;
grant insert(department_id,title,body,critical,created_by),update(archived) on public.rj_announcements to authenticated;
create policy rj_notice_read on public.rj_announcements for select to authenticated using(public.rj_notice_access(id,false));
create policy rj_notice_insert on public.rj_announcements for insert to authenticated with check(public.is_admin(department_id) and public.rj_module(department_id,'communications') and created_by=auth.uid());
create policy rj_notice_archive on public.rj_announcements for update to authenticated using(public.rj_notice_access(id,true)) with check(public.is_admin(department_id) and public.rj_module(department_id,'communications'));
create policy rj_ack_read on public.rj_notice_ack for select to authenticated using(public.rj_notice_access(notice_id,false) and (user_id=auth.uid() or public.rj_notice_access(notice_id,true)));
create function public.rj_acknowledge(a uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.rj_notice_access(a,false) or not exists(select 1 from public.rj_announcements where id=a and critical and not archived) then raise exception 'Notice unavailable'; end if;
 insert into public.rj_notice_ack(notice_id,user_id) values(a,auth.uid()) on conflict do nothing;
end $$;
create trigger rj_notice_audit after insert or update on public.rj_announcements for each row execute function public.log_change();
revoke all on function public.rj_notice_access(uuid,boolean),public.rj_acknowledge(uuid) from public,anon,authenticated;
grant execute on function public.rj_notice_access(uuid,boolean),public.rj_acknowledge(uuid) to authenticated;
-- Private department document library. Object names are department UUID / random UUID_filename.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('rj-documents','rj-documents',false,10485760,array['application/pdf','image/jpeg','image/png']) on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create function public.rj_document_access(p text,manage boolean) returns boolean language plpgsql stable security definer set search_path='' as $$
declare parts text[]:=string_to_array(p,'/'); d uuid;
begin
 if auth.uid() is null or cardinality(parts)<>2 or parts[1]!~'^[0-9a-fA-F-]{36}$' or parts[2]!~'^[0-9a-fA-F-]{36}_[A-Za-z0-9_.-]{1,120}$' then return false; end if;
 begin d:=parts[1]::uuid; exception when invalid_text_representation then return false; end;
 return public.rj_module(d,'documents') and public.is_member(d) and (not manage or public.is_admin(d));
end $$;
revoke all on function public.rj_document_access(text,boolean) from public,anon,authenticated;
grant execute on function public.rj_document_access(text,boolean) to authenticated;
-- Listing storage folders requires a separate path check; only department members can list.
create function public.rj_document_read(p text) returns boolean language plpgsql stable security definer set search_path='' as $$
declare d uuid; first_part text:=split_part(p,'/',1);
begin
 if auth.uid() is null or first_part!~'^[0-9a-fA-F-]{36}$' then return false; end if;
 begin d:=first_part::uuid; exception when invalid_text_representation then return false; end;
 return public.is_member(d) and public.rj_module(d,'documents');
end $$;
revoke all on function public.rj_document_read(text) from public,anon,authenticated;
grant execute on function public.rj_document_read(text) to authenticated;
create policy rj_documents_read on storage.objects for select to authenticated using(bucket_id='rj-documents' and public.rj_document_read(name));
create policy rj_documents_insert on storage.objects for insert to authenticated with check(bucket_id='rj-documents' and public.rj_document_access(name,true));
create policy rj_documents_delete on storage.objects for delete to authenticated using(bucket_id='rj-documents' and public.rj_document_access(name,true));
-- Administrative aggregate report; no cross-department data.
create function public.rj_department_report(d uuid,y integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare out jsonb;
begin
 if not public.is_admin(d) or not public.rj_module(d,'reports') or y not between 1900 and 2200 then raise exception 'Report unavailable'; end if;
 select jsonb_build_object('active_members',(select count(*) from public.memberships where department_id=d and status='active'), 'verified_training_minutes',case when public.rj_module(d,'training_records') then (select coalesce(sum(v.minutes),0) from (select r.minutes from public.rj_training_records r join public.rj_training_events e on e.id=r.event_id where e.department_id=d and not e.cancelled and extract(year from e.starts_at at time zone 'UTC')=y union all select m.minutes from public.rj_manual_training m where m.department_id=d and m.status='verified' and extract(year from m.completed_on)=y) v) end,'active_assets',case when public.rj_module(d,'inventory') then (select count(*) from public.rj_issued_equipment where department_id=d and condition<>'Retired') end,'open_work_orders',case when public.rj_module(d,'maintenance') then (select count(*) from public.rj_maintenance_orders where department_id=d and status not in ('Resolved','Cancelled')) end,'apparatus_in_service',case when public.rj_module(d,'apparatus') then (select count(*) from public.rj_apparatus where department_id=d and status='In service') end) into out;
 return out;
end $$;
revoke all on function public.rj_department_report(uuid,integer) from public,anon,authenticated;
grant execute on function public.rj_department_report(uuid,integer) to authenticated;
commit;
