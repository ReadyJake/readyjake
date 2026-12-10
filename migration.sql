begin;
alter table public.rj_officer_permissions drop constraint rj_officer_permissions_permission_check;
alter table public.rj_officer_permissions add constraint rj_officer_permissions_permission_check check(permission in ('training','events','attendance','qualifications','equipment','treasurer','secretary','station'));
create or replace function public.rj_set_permission(d uuid,u uuid,k text,enabled boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin(d) or enabled is null or k is null or k not in ('training','events','attendance','qualifications','equipment','treasurer','secretary','station') or not exists(select 1 from public.memberships where department_id=d and user_id=u and status='active') then raise exception 'Not authorized or invalid member/permission'; end if;
 if enabled then insert into public.rj_officer_permissions values(d,u,k) on conflict do nothing; else delete from public.rj_officer_permissions where department_id=d and user_id=u and permission=k; end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'officer permission changed',jsonb_build_object('member',u,'permission',k,'enabled',enabled));
end $$;

create or replace function public.rj_station_notice(d uuid,n text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.rj_can(d,'station') or not public.rj_module(d,'calls') or length(coalesce(n,''))>1000 then raise exception 'Not authorized or invalid notice'; end if;
 update public.rj_station_displays set board_notice=coalesce(n,'') where department_id=d and not revoked;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'station announcement changed',jsonb_build_object('cleared',coalesce(n,'')=''));
end $$;
create function public.rj_station_message_status(d uuid) returns table(board_notice text) language plpgsql stable security definer set search_path='' as $$
begin
 if not public.rj_can(d,'station') or not public.rj_module(d,'calls') then raise exception 'Not authorized'; end if;
 return query select v.board_notice from public.rj_station_displays v where v.department_id=d and not v.revoked;
end $$;
revoke all on function public.rj_station_message_status(uuid),public.rj_station_notice(uuid,text) from public,anon,authenticated;
grant execute on function public.rj_station_message_status(uuid),public.rj_station_notice(uuid,text) to authenticated;
commit;
