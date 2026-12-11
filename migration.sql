begin;
-- Extend only the category constraints; preserve all other device and queue checks.
alter table public.rj_push_devices drop constraint rj_push_devices_categories_check;
alter table public.rj_push_devices add constraint rj_push_devices_categories_check check(categories <@ array['messages','replies','critical','cancellations','events','registrations','membership_requests','department_requests']::text[]);
alter table public.rj_push_jobs drop constraint rj_push_jobs_category_check;
alter table public.rj_push_jobs add constraint rj_push_jobs_category_check check(category in ('messages','replies','critical','cancellations','events','test','registrations','membership_requests','department_requests'));
create or replace function public.rj_push_register(e text,p text,a text,c text[]) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or not exists(select 1 from public.profiles where id=u) then raise exception 'Sign in and complete your profile first'; end if;
 if not public.rj_push_endpoint_ok(e) or length(e)>2048 or p is null or a is null or c is null or array_position(c,null) is not null or cardinality(c)>8 or not(c <@ array['messages','replies','critical','cancellations','events','registrations','membership_requests','department_requests']::text[]) then raise exception 'Invalid push subscription or unsupported browser'; end if;
 perform 1 from auth.users where id=u for update;
 if (select count(*) from public.rj_push_devices where user_id=u and enabled and endpoint<>e)>=10 then raise exception 'Device limit reached; disable another device first'; end if;
 insert into public.rj_push_devices(user_id,endpoint,p256dh,auth_key,categories) values(u,e,p,a,c)
 on conflict(endpoint) do update set p256dh=excluded.p256dh,auth_key=excluded.auth_key,categories=excluded.categories,enabled=true,updated_at=now()
 where rj_push_devices.user_id=u;
 if not found then raise exception 'Subscription belongs to another account; disable it in that account or unsubscribe locally and try again'; end if;
end $$;
create or replace function public.rj_push_claim() returns table(job_id uuid,lease_id uuid,endpoint text,p256dh text,auth_key text,category text)
language plpgsql security definer set search_path='' as $$
begin
 delete from public.rj_push_jobs j where j.created_at<now()-interval '7 days';
 update public.rj_push_jobs j set completed_at=now() where j.completed_at is null and (j.expires_at<=now() or j.attempts>=5) and j.available_at<=now();
 return query
 with picked as (
  select j.id from public.rj_push_jobs j join public.rj_push_devices v on v.id=j.device_id
  where j.completed_at is null and j.available_at<=now() and j.expires_at>now() and j.attempts<5 and v.enabled
   and (j.category='test' or j.category=any(v.categories))
   and (
    j.category='test'
    or (j.category in ('registrations','department_requests') and exists(select 1 from public.platform_founders f where f.user_id=v.user_id))
    or (j.category='membership_requests' and exists(select 1 from public.memberships m join public.departments t on t.id=m.department_id where m.user_id=v.user_id and m.status='active' and m.role='admin' and t.verified and t.archived_at is null and m.department_id=j.department_id))
    or (j.category in ('messages','replies','critical','cancellations','events') and exists(select 1 from public.memberships m join public.departments t on t.id=m.department_id where m.user_id=v.user_id and m.status='active' and t.verified and t.archived_at is null and (j.department_id is null or m.department_id=j.department_id)))
   )
   and (j.category='test' or not exists(select 1 from public.rj_network_messages nm where nm.id=j.source_id) or exists(select 1 from public.rj_network_messages nm join public.rj_network_people np on np.thread_id=nm.thread_id where nm.id=j.source_id and np.user_id=v.user_id and public.rj_network_officer(np.department_id,np.user_id)))
  order by case j.category when 'test' then 0 when 'critical' then 1 when 'cancellations' then 2 else 3 end,j.created_at
  limit 20 for update of j skip locked
 ), leased as (
  update public.rj_push_jobs j set lease=gen_random_uuid(),attempts=j.attempts+1,available_at=now()+interval '10 minutes' from picked p where j.id=p.id returning j.*
 )
 select l.id,l.lease,v.endpoint,v.p256dh,v.auth_key,l.category from leased l join public.rj_push_devices v on v.id=l.device_id;
end $$;

-- Founder registration alerts are deliberately generic and include unconfirmed signups.
create function public.rj_signup_alert() returns trigger
language plpgsql security definer set search_path='' as $$
declare f record;
begin
 for f in select user_id from public.platform_founders loop
  perform public.rj_push_enqueue(f.user_id,'registrations',new.id,null);
 end loop;
 return new;
exception when others then
 raise warning 'ReadyJake signup alert failed: %',sqlstate;
 return new;
end $$;
create trigger rj_signup_alert after insert on auth.users for each row execute function public.rj_signup_alert();

-- Only notify when a membership enters pending status (including rejoin requests).
create function public.rj_membership_request_alert() returns trigger
language plpgsql security definer set search_path='' as $$
declare a record; request_id uuid;
begin
 if new.status<>'pending' then return new; end if;
 if tg_op='UPDATE' then
  if old.status='pending' then return new; end if;
 end if;
 if not exists(select 1 from public.departments where id=new.department_id and verified and archived_at is null) then return new; end if;
 request_id:=gen_random_uuid();
 for a in select user_id from public.memberships where department_id=new.department_id and status='active' and role='admin' and user_id<>new.user_id loop
  perform public.rj_push_enqueue(a.user_id,'membership_requests',request_id,new.department_id);
 end loop;
 return new;
exception when others then
 raise warning 'ReadyJake membership alert failed: %',sqlstate;
 return new;
end $$;
create trigger rj_membership_request_alert after insert or update of status on public.memberships for each row execute function public.rj_membership_request_alert();

create function public.rj_department_request_alert() returns trigger
language plpgsql security definer set search_path='' as $$
declare f record;
begin
 if new.status='pending' then
  for f in select user_id from public.platform_founders where user_id<>new.applicant loop
   perform public.rj_push_enqueue(f.user_id,'department_requests',new.id,null);
  end loop;
 end if;
 return new;
exception when others then
 raise warning 'ReadyJake department application alert failed: %',sqlstate;
 return new;
end $$;
create trigger rj_department_request_alert after insert on public.department_applications for each row execute function public.rj_department_request_alert();

-- Count only requests the signed-in user may approve. No other department data returned.
create function public.rj_approval_counts(d uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'membership',case when public.is_admin(d) and exists(select 1 from public.departments where id=d and verified and archived_at is null) then (select count(*) from public.memberships where department_id=d and status='pending') else 0 end,
 'departments',case when public.rj_is_founder() then (select count(*) from public.department_applications where status='pending') else 0 end
 )
$$;
revoke all on function public.rj_signup_alert(),public.rj_membership_request_alert(),public.rj_department_request_alert(),public.rj_approval_counts(uuid) from public,anon,authenticated;
grant execute on function public.rj_approval_counts(uuid) to authenticated;
-- Preserve existing notification preferences. The founder requested these alerts now;
-- enable them on the requesting founder's already enabled devices only.
update public.rj_push_devices set categories=array(select distinct unnest(categories||array['registrations','membership_requests','department_requests']::text[]))
where enabled and user_id='19343d32-832d-4fba-b734-3e61e9e3cb7f'::uuid and exists(select 1 from public.platform_founders f where f.user_id=rj_push_devices.user_id);
commit;
