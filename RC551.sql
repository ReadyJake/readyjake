-- RC551: private member contact profile. Run after RC549.
begin;
set local lock_timeout='10s';
create table if not exists public.rj551_contact_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 address text not null, address2 text not null default '', city text not null,
 region text not null, postal text not null, home_phone text not null default '',
 cell_phone text not null default '', contact_email text not null,
 emergency_contacts jsonb not null,
 updated_at timestamptz not null default now(),
 check(length(address) between 1 and 200 and length(address2)<=200 and length(city) between 1 and 100 and length(region) between 1 and 100 and length(postal) between 1 and 30),
 check(length(home_phone)<=80 and length(cell_phone)<=80 and length(contact_email) between 3 and 254),
 check(jsonb_typeof(emergency_contacts)='array' and jsonb_array_length(emergency_contacts) between 1 and 2)
);
alter table public.rj551_contact_profiles enable row level security;
revoke all on public.rj551_contact_profiles from public,anon,authenticated;
-- Only narrow RPCs may access the private table.
create or replace function public.rj551_my_contact()
returns jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(c)-'user_id' from public.rj551_contact_profiles c where c.user_id=auth.uid()
$$;
create or replace function public.rj551_save_contact(p jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); n text:=trim(coalesce(p->>'name',''));
 a text:=trim(coalesce(p->>'address','')); a2 text:=trim(coalesce(p->>'address2',''));
 ci text:=trim(coalesce(p->>'city','')); re text:=trim(coalesce(p->>'region',''));
 po text:=trim(coalesce(p->>'postal','')); hp text:=trim(coalesce(p->>'home_phone',''));
 cp text:=trim(coalesce(p->>'cell_phone','')); em text:=trim(coalesce(p->>'contact_email',''));
 contacts jsonb:=p->'emergency_contacts'; item jsonb; normalized jsonb:='[]'::jsonb;
 cn text; cr text; ct text;
begin
 if u is null or not exists(select 1 from auth.users where id=u) then raise exception 'Sign in first' using errcode='42501';end if;
 if jsonb_typeof(p) is distinct from 'object' or length(n) not between 2 and 100
 or length(a) not between 1 and 200 or length(a2)>200 or length(ci) not between 1 and 100
 or length(re) not between 1 and 100 or length(po) not between 1 and 30
 or length(hp)>80 or length(cp)>80 or (hp='' and cp='')
 or (hp<>'' and length(regexp_replace(hp,'[^0-9]','','g'))<7)
 or (cp<>'' and length(regexp_replace(cp,'[^0-9]','','g'))<7)
 or length(em)>254 or em !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
 or jsonb_typeof(contacts) is distinct from 'array'
 then raise exception 'Complete the required profile, valid email and at least one phone'; end if;
 if jsonb_array_length(contacts) not between 1 and 2 then raise exception 'Enter at least one emergency contact';end if;
 for item in select value from jsonb_array_elements(contacts) loop
  cn:=trim(coalesce(item->>'name','')); cr:=trim(coalesce(item->>'relationship','')); ct:=trim(coalesce(item->>'phone',''));
  if jsonb_typeof(item) is distinct from 'object' or length(cn) not between 2 and 100 or length(cr) not between 1 and 100 or length(ct)>80 or length(regexp_replace(ct,'[^0-9]','','g'))<7
  then raise exception 'Each emergency contact requires a name, relationship and valid phone';end if;
  normalized:=normalized||jsonb_build_array(jsonb_build_object('name',cn,'relationship',cr,'phone',ct));
 end loop;
 insert into public.profiles(id,display_name) values(u,n)
 on conflict(id) do update set display_name=excluded.display_name;
 insert into public.rj551_contact_profiles(user_id,address,address2,city,region,postal,home_phone,cell_phone,contact_email,emergency_contacts)
 values(u,a,a2,ci,re,po,hp,cp,em,normalized)
 on conflict(user_id) do update set address=excluded.address,address2=excluded.address2,city=excluded.city,region=excluded.region,postal=excluded.postal,
 home_phone=excluded.home_phone,cell_phone=excluded.cell_phone,contact_email=excluded.contact_email,emergency_contacts=excluded.emergency_contacts,updated_at=now();
end $$;
-- Only active department administrators can view contact details of an active
-- member of their own verified, nonarchived department. No directory-wide PII.
create or replace function public.rj551_member_contact(d uuid,u uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.memberships m where m.department_id=d and m.user_id=auth.uid() and m.status='active' and m.role='admin')
 or not exists(select 1 from public.departments x where x.id=d and x.verified and x.archived_at is null)
 or not exists(select 1 from public.memberships m where m.department_id=d and m.user_id=u and m.status='active')
 then raise exception 'Active department administrator required' using errcode='42501';end if;
 return (select to_jsonb(c)-'user_id' from public.rj551_contact_profiles c where c.user_id=u);
end $$;
revoke all on function public.rj551_my_contact(),public.rj551_save_contact(jsonb),public.rj551_member_contact(uuid,uuid) from public,anon,authenticated;
grant execute on function public.rj551_my_contact(),public.rj551_save_contact(jsonb),public.rj551_member_contact(uuid,uuid) to authenticated;
-- Enforce complete contact data for NEW self-service membership requests only.
-- Existing active members, managed-member creation and emergency operations are unaffected.
create or replace function public.rj551_require_contact_for_request()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='pending' and new.user_id=auth.uid()
 and not exists(select 1 from public.rj551_contact_profiles c where c.user_id=new.user_id)
 then raise exception 'Complete your required contact profile before requesting membership';end if;
 return new;
end $$;
drop trigger if exists rj551_require_contact_for_request on public.memberships;
create trigger rj551_require_contact_for_request before insert or update of status on public.memberships
 for each row execute function public.rj551_require_contact_for_request();
revoke all on function public.rj551_require_contact_for_request() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
select 'RC551 private member contact profiles installed' as status;
