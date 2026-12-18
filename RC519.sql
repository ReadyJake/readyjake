-- ReadyJake RC519: optional department branding, manually enabled by founder.
-- Requires RC518 and existing ReadyJake authorization helpers.
begin;

create table if not exists public.rj519_branding (
 department_id uuid primary key references public.departments(id) on delete cascade,
 entitled boolean not null default false,
 published boolean not null default false,
 motto text not null default '' check (char_length(motto)<=100),
 accent text not null default '#bc5758' check (accent ~ '^#[0-9A-Fa-f]{6}$'),
 logo_png text check (logo_png is null or char_length(logo_png)<=220000),
 revision uuid not null default gen_random_uuid(),
 updated_at timestamptz not null default now(),
 check (not published or entitled)
);
alter table public.rj519_branding enable row level security;
revoke all on public.rj519_branding from public, anon, authenticated;

create or replace function public.rj519_founder_list()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.platform_founders where user_id=auth.uid()) then
  raise exception 'Founder access required';
 end if;
 return coalesce((
  select jsonb_agg(jsonb_build_object('id',d.id,'name',d.name,'state',d.state,
   'entitled',coalesce(b.entitled,false),'published',coalesce(b.published,false))
   order by d.name,d.id)
  from public.departments d left join public.rj519_branding b on b.department_id=d.id
  where d.verified and d.archived_at is null
 ),'[]'::jsonb);
end $$;

create or replace function public.rj519_set_entitlement(d uuid, enabled boolean)
returns void language plpgsql security definer set search_path to '' as $$
begin
 if auth.uid() is null or enabled is null or not exists(
  select 1 from public.platform_founders where user_id=auth.uid()
 ) or not exists(select 1 from public.departments where id=d and verified and archived_at is null) then
  raise exception 'Founder access and active department required';
 end if;
 insert into public.rj519_branding as b(department_id,entitled)
 values(d,enabled)
 on conflict(department_id) do update set entitled=excluded.entitled,
 published=b.published and excluded.entitled,
 revision=gen_random_uuid(),updated_at=now();
 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'department branding entitlement',jsonb_build_object('enabled',enabled));
end $$;

create or replace function public.rj519_get_branding(d uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare b public.rj519_branding%rowtype; admin boolean;
begin
 if auth.uid() is null or not exists(
  select 1 from public.memberships m join public.departments t on t.id=m.department_id
  where m.department_id=d and m.user_id=auth.uid() and m.status='active'
    and t.verified and t.archived_at is null
 ) then return null; end if;
 select exists(select 1 from public.memberships where department_id=d
   and user_id=auth.uid() and status='active' and role='admin') into admin;
 select * into b from public.rj519_branding where department_id=d;
 if not found then
  if admin then return jsonb_build_object('entitled',false,'published',false); end if;
  return null;
 end if;
 if admin or (b.entitled and b.published) then
  return jsonb_build_object('entitled',b.entitled,'published',b.published,
   'motto',b.motto,'accent',b.accent,'logo_png',b.logo_png,'revision',b.revision);
 end if;
 return null;
end $$;

create or replace function public.rj519_save_branding(d uuid, p boolean, motto text, accent text, logo text)
returns void language plpgsql security definer set search_path to '' as $$
declare raw bytea; w bigint; h bigint;
begin
 if auth.uid() is null or p is null or not exists(
  select 1 from public.memberships m join public.departments t on t.id=m.department_id
  where m.department_id=d and m.user_id=auth.uid() and m.status='active' and m.role='admin'
    and t.verified and t.archived_at is null
 ) then raise exception 'Department administrator required'; end if;
 if motto is null or char_length(motto)>100 or accent is null or accent !~ '^#[0-9A-Fa-f]{6}$' then
  raise exception 'Invalid branding settings';
 end if;
 if logo is not null then
  if char_length(logo)>220000 or char_length(logo)<44 or logo !~ '^[A-Za-z0-9+/]+={0,2}$' then
   raise exception 'Invalid PNG logo';
  end if;
  raw:=decode(logo,'base64');
  if octet_length(raw)<33 or substring(raw from 1 for 16)<>decode('89504e470d0a1a0a0000000d49484452','hex') then
   raise exception 'PNG logo required';
  end if;
  w:=get_byte(raw,16)::bigint*16777216+get_byte(raw,17)*65536+get_byte(raw,18)*256+get_byte(raw,19);
  h:=get_byte(raw,20)::bigint*16777216+get_byte(raw,21)*65536+get_byte(raw,22)*256+get_byte(raw,23);
  if w not between 1 and 512 or h not between 1 and 512 then raise exception 'Logo dimensions exceed 512 pixels'; end if;
 end if;
 update public.rj519_branding b set published=p,motto=trim(rj519_save_branding.motto),
  accent=rj519_save_branding.accent,logo_png=logo,revision=gen_random_uuid(),updated_at=now()
 where b.department_id=d and b.entitled;
 if not found then raise exception 'Department branding is not enabled'; end if;
 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'department branding saved',jsonb_build_object('published',p));
end $$;

-- Station links are bearer secrets. Only published branding belonging to the
-- authorized display's own verified, nonarchived department is exposed.
create or replace function public.rj519_station_branding(s uuid, known uuid default null)
returns jsonb language sql stable security definer set search_path to '' as $$
 select jsonb_build_object('entitled',true,'published',true,'revision',b.revision)
  || case when known is not distinct from b.revision then '{}'::jsonb
     else jsonb_build_object('motto',b.motto,'accent',b.accent,'logo_png',b.logo_png) end
 from public.rj_station_displays v
 join public.departments d on d.id=v.department_id
 join public.rj519_branding b on b.department_id=d.id
 where v.secret=s and not v.revoked and d.verified and d.archived_at is null
  and b.entitled and b.published and public.rj_module(d.id,'calls')
 limit 1
$$;

revoke all on function public.rj519_founder_list() from public,anon,authenticated;
revoke all on function public.rj519_set_entitlement(uuid,boolean) from public,anon,authenticated;
revoke all on function public.rj519_get_branding(uuid) from public,anon,authenticated;
revoke all on function public.rj519_save_branding(uuid,boolean,text,text,text) from public,anon,authenticated;
revoke all on function public.rj519_station_branding(uuid,uuid) from public,anon,authenticated;
grant execute on function public.rj519_founder_list(),public.rj519_set_entitlement(uuid,boolean),
 public.rj519_get_branding(uuid),public.rj519_save_branding(uuid,boolean,text,text,text) to authenticated;
grant execute on function public.rj519_station_branding(uuid,uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;
