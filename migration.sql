begin;
alter table public.memberships add column radio_id text check (radio_id is null or radio_id ~ '^[A-Z0-9][A-Z0-9 /-]{0,23}$');
create unique index rj_department_radio_unique on public.memberships(department_id,radio_id) where radio_id is not null;
create function public.rj_set_radio(d uuid,u uuid,v text) returns void language plpgsql security definer set search_path='' as $$
declare code text:=nullif(upper(trim(v)),'');
begin
 if not public.is_admin(d) or not exists(select 1 from public.departments where id=d and verified and archived_at is null) then raise exception 'Not authorized'; end if;
 update public.memberships set radio_id=code where department_id=d and user_id=u and (status='active' or code is null);
 if not found then raise exception 'Active membership required'; end if;
 insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'radio identifier changed',jsonb_build_object('member',u,'radio_id',code));
exception when unique_violation then raise exception 'Radio identifier already assigned in this department';
end $$;
-- Internal formatter: only used by existing authorized functions and snapshot triggers.
create function public.rj_identity(d uuid,u uuid) returns text language sql stable security definer set search_path='' as $$
 select concat_ws(' · ', case when r.name is null or lower(p.display_name)=lower(r.name) or starts_with(lower(p.display_name),lower(r.name)||' ') then p.display_name else r.name||' '||p.display_name end,m.radio_id)
 from public.profiles p left join public.memberships m on m.user_id=p.id and m.department_id=d left join public.ranks r on r.id=m.rank_id and r.department_id=d where p.id=u
$$;
revoke all on function public.rj_identity(uuid,uuid),public.rj_set_radio(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.rj_set_radio(uuid,uuid,text) to authenticated;
-- Department members can read identities only inside their active department.
create function public.rj_department_identities(d uuid) returns table(user_id uuid,display_name text) language sql stable security definer set search_path='' as $$
 select m.user_id,public.rj_identity(d,m.user_id) from public.memberships m where m.department_id=d and m.status='active' and public.is_member(d) and exists(select 1 from public.departments t where t.id=d and t.verified and t.archived_at is null)
$$;
revoke all on function public.rj_department_identities(uuid) from public,anon,authenticated;
grant execute on function public.rj_department_identities(uuid) to authenticated;

create or replace function public.rj_officer_roster(d uuid,k text) returns table(user_id uuid,display_name text) language sql stable security definer set search_path='' as $$
 select m.user_id,public.rj_identity(d,m.user_id) from public.memberships m join public.profiles p on p.id=m.user_id where m.department_id=d and m.status='active' and k in ('training','events','attendance','qualifications','equipment') and public.rj_can(d,k) and case k when 'training' then (public.rj_module(d,'training_calendar') or public.rj_module(d,'training_records')) when 'events' then public.rj_module(d,'training_calendar') when 'attendance' then public.rj_module(d,'attendance') when 'equipment' then (public.rj_module(d,'personnel') or public.rj_module(d,'inventory'))
 else public.rj_module(d,'personnel') end order by public.rj_identity(d,m.user_id);
$$;

create or replace function public.rj_personnel_roster(d uuid)
returns table(user_id uuid, display_name text, rank_name text)
language sql stable security definer set search_path='' as $$
 select m.user_id,public.rj_identity(d,m.user_id),r.name from public.memberships m
 join public.profiles p on p.id=m.user_id
 left join public.ranks r on r.id=m.rank_id and r.department_id=m.department_id
 where m.department_id=d and m.status='active' and public.is_member(d) and public.rj_module(d,'personnel')
 order by r.sort_order nulls last,public.rj_identity(d,m.user_id)
$$;

create or replace function public.rj_call_roster(d uuid) returns table(user_id uuid,display_name text) language sql stable security definer set search_path='' as $$
 select m.user_id,public.rj_identity(d,m.user_id) from public.memberships m join public.profiles p on p.id=m.user_id where m.department_id=d and m.status='active' and public.rj_call_manage(d) order by public.rj_identity(d,m.user_id)
$$;

create or replace function public.rj_calendar_invitable(e uuid) returns table(user_id uuid,display_name text) language sql stable security definer set search_path='' as $$ select m.user_id,public.rj_identity(c.department_id,m.user_id) from public.rj_calendar_events c join public.memberships m on m.department_id=c.department_id join public.profiles p on p.id=m.user_id where c.id=e and public.rj_calendar_access(e,true) and public.rj_calendar_audience(e,m.user_id) order by public.rj_identity(c.department_id,m.user_id) $$;

create or replace function public.rj_message_roster(d uuid)
returns table(user_id uuid,display_name text,rank_name text,officer boolean)
language sql stable security definer set search_path='' as $$
 select m.user_id,public.rj_identity(d,m.user_id),coalesce(r.name,''),
 (m.role='admin' or exists(select 1 from public.rj_officer_permissions o where o.department_id=d and o.user_id=m.user_id))
 from public.memberships m join public.profiles p on p.id=m.user_id
 left join public.ranks r on r.id=m.rank_id and r.department_id=d
 where m.department_id=d and m.status='active' and public.is_admin(d) and public.rj_module(d,'communications')
 order by public.rj_identity(d,m.user_id)
$$;

create or replace function public.rj_message_recipients(a uuid)
returns table(user_id uuid,display_name text,acknowledged_at timestamptz)
language sql stable security definer set search_path='' as $$
 select p.id,public.rj_identity(n.department_id,p.id),k.acknowledged_at from public.rj_announcements n
 join public.profiles p on (case when n.targeted then exists(select 1 from public.rj_notice_recipients r where r.notice_id=a and r.user_id=p.id) else exists(select 1 from public.memberships m where m.department_id=n.department_id and m.user_id=p.id and m.status='active') end)
 left join public.rj_notice_ack k on k.notice_id=a and k.user_id=p.id
 where n.id=a and public.rj_notice_access(a,true) order by public.rj_identity(n.department_id,p.id)
$$;

create or replace function public.rj_network_history(k uuid) returns table(message_id uuid,sender uuid,display_name text,department_name text,body text,created_at timestamptz) language plpgsql stable security definer set search_path='' as $$ begin if not public.rj_network_access(k) then raise exception 'Conversation unavailable'; end if; return query select m.id,m.sender,public.rj_identity(x.department_id,m.sender),d.name,m.body,m.created_at from public.rj_network_messages m join public.rj_network_people x on x.thread_id=m.thread_id and x.user_id=m.sender join public.profiles p on p.id=m.sender join public.departments d on d.id=x.department_id where m.thread_id=k order by m.created_at,m.id; end $$;

create or replace function public.rj_network_directory(d uuid,q text,local_only boolean) returns table(user_id uuid,department_id uuid,display_name text,department_name text,state text,district text,titles text) language plpgsql stable security definer set search_path='' as $$
begin
 if not public.rj_network_officer(d,auth.uid()) then raise exception 'Not authorized'; end if;
 return query select m.user_id,m.department_id,public.rj_identity(m.department_id,m.user_id),t.name,t.state,t.district_key,concat_ws(' · ',r.name,extra.names) from public.memberships m join public.departments t on t.id=m.department_id join public.profiles p on p.id=m.user_id left join public.ranks r on r.id=m.rank_id and not r.archived left join lateral (select string_agg(distinct rr.name,' · ') names from public.rj_additional_ranks x join public.ranks rr on rr.id=x.rank_id and rr.department_id=x.department_id and not rr.archived where x.department_id=m.department_id and x.user_id=m.user_id and x.rank_id is distinct from m.rank_id) extra on true where m.user_id<>auth.uid() and public.rj_network_officer(m.department_id,m.user_id) and (not coalesce(local_only,false) or m.department_id=d) and (trim(coalesce(q,''))='' or strpos(lower(concat_ws(' ',public.rj_identity(m.department_id,m.user_id),t.name,t.state,t.district_key,r.name,extra.names)),lower(trim(q)))>0) order by public.rj_identity(m.department_id,m.user_id),t.name limit 100;
end $$;

create or replace function public.rj_network_inbox() returns table(thread_id uuid,subject text,participants text,last_at timestamptz,blue bigint,green bigint) language sql stable security definer set search_path='' as $$
 select t.id,t.subject,(select string_agg(public.rj_identity(x.department_id,x.user_id)||' · '||d.name,', ' order by public.rj_identity(x.department_id,x.user_id)) from public.rj_network_people x join public.profiles p on p.id=x.user_id join public.departments d on d.id=x.department_id where x.thread_id=t.id and x.user_id<>auth.uid()),max(m.created_at),count(*) filter(where m.sender<>auth.uid() and r.message_id is null and m.id=first_msg.id),count(*) filter(where m.sender<>auth.uid() and r.message_id is null and m.id<>first_msg.id) from public.rj_network_threads t join public.rj_network_messages m on m.thread_id=t.id cross join lateral (select a.id from public.rj_network_messages a where a.thread_id=t.id order by a.created_at,a.id limit 1) first_msg left join public.rj_network_reads r on r.message_id=m.id and r.user_id=auth.uid() where public.rj_network_access(t.id) group by t.id order by max(m.created_at) desc;
$$;

create or replace function public.rj_training_participants(e uuid) returns table(user_id uuid,display_name text) language sql stable security definer set search_path='' as $$
 select distinct p.id,public.rj_identity(coalesce((select rr.representing_department from public.rj_training_rsvp rr where rr.event_id=e and rr.user_id=p.id and public.rj_training_eligible(e,p.id,rr.representing_department)),(select mm.department_id from public.memberships mm where mm.user_id=p.id and public.rj_training_eligible(e,p.id,mm.department_id) order by (mm.department_id=t.department_id) desc,mm.department_id limit 1)),p.id) from public.profiles p join public.memberships m on m.user_id=p.id join public.rj_training_events t on t.id=e where public.rj_event_access(e,true) and public.rj_training_eligible(e,p.id,m.department_id) and (m.department_id=t.department_id or exists(select 1 from public.rj_training_rsvp r where r.event_id=e and r.user_id=p.id) or exists(select 1 from public.rj_training_checkins c where c.event_id=e and c.user_id=p.id)) order by public.rj_identity(coalesce((select rr.representing_department from public.rj_training_rsvp rr where rr.event_id=e and rr.user_id=p.id and public.rj_training_eligible(e,p.id,rr.representing_department)),(select mm.department_id from public.memberships mm where mm.user_id=p.id and public.rj_training_eligible(e,p.id,mm.department_id) order by (mm.department_id=t.department_id) desc,mm.department_id limit 1)),p.id)
$$;

create or replace function public.rj_beta_report(d uuid,y integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; a date; b date;
begin
 if not public.is_admin(d) or not public.rj_module(d,'reports') or y is null or y not between 1900 and 2200 then raise exception 'Report unavailable'; end if;
 a:=make_date(y,1,1); b:=make_date(y+1,1,1);
 with training as (
 select r.user_id,e.title,r.minutes from public.rj_training_records r join public.rj_training_events e on e.id=r.event_id where e.department_id=d and not e.cancelled and (e.starts_at at time zone 'UTC')::date>=a and (e.starts_at at time zone 'UTC')::date<b and public.rj_module(d,'training_records')
 union all select m.user_id,m.title,m.minutes from public.rj_manual_training m where m.department_id=d and m.status='verified' and m.completed_on>=a and m.completed_on<b and public.rj_module(d,'training_records')
 ), calls as (select c.id from public.rj_calls c where c.department_id=d and not c.cancelled and (c.started_at at time zone 'UTC')::date>=a and (c.started_at at time zone 'UTC')::date<b and c.started_at<=now() and public.rj_module(d,'calls')),
 sessions as (select s.id,s.kind from public.rj_sessions s where s.department_id=d and not s.cancelled and (s.starts_at at time zone 'UTC')::date>=a and (s.starts_at at time zone 'UTC')::date<b and s.starts_at<=now() and public.rj_module(d,'attendance')),
 calendar as (select c.id,c.category from public.rj_calendar_events c where c.department_id=d and not c.cancelled and c.attendance_enabled and (c.starts_at at time zone 'UTC')::date>=a and (c.starts_at at time zone 'UTC')::date<b and c.starts_at<=now() and public.rj_module(d,'training_calendar')),
 roster as (select m.user_id,public.rj_identity(d,m.user_id) as display_name from public.memberships m join public.profiles p on p.id=m.user_id where m.department_id=d and m.status='active'),
 member_rows as (select r.display_name as member,case when public.rj_module(d,'training_records') then (select coalesce(sum(t.minutes),0) from training t where t.user_id=r.user_id) end as training_minutes,case when public.rj_module(d,'calls') then (select count(*) from public.rj_call_attendance ca join calls c on c.id=ca.call_id where ca.department_id=d and ca.user_id=r.user_id) end as calls_attended,case when public.rj_module(d,'calls') then (select count(*) from calls) end as department_calls,case when public.rj_module(d,'attendance') then (select count(*) from public.rj_session_attendance sa join sessions s on s.id=sa.session_id where sa.user_id=r.user_id and s.kind='meeting') end as legacy_meetings,case when public.rj_module(d,'attendance') then (select count(*) from public.rj_session_attendance sa join sessions s on s.id=sa.session_id where sa.user_id=r.user_id and s.kind='work') end as legacy_work_sessions,case when public.rj_module(d,'training_calendar') then (select count(*) from public.rj_calendar_attendance ca join calendar c on c.id=ca.event_id where ca.user_id=r.user_id) end as calendar_attendance from roster r),
 requirements as (select r.display_name as member,q.label as requirement,q.target_minutes,(select coalesce(sum(t.minutes),0) from training t where t.user_id=r.user_id and (q.match_title='' or lower(trim(t.title))=lower(trim(q.match_title)))) as credited_minutes from roster r cross join public.rj_training_requirements q where q.department_id=d and q.active and public.rj_module(d,'training_records'))
 select jsonb_build_object('summary',public.rj_department_report(d,y),'members',coalesce((select jsonb_agg(to_jsonb(m) order by m.member) from member_rows m),'[]'::jsonb),'requirements',coalesce((select jsonb_agg(to_jsonb(q) order by q.member,q.requirement) from requirements q),'[]'::jsonb),'equipment',coalesce((select jsonb_agg(jsonb_build_object('asset',e.asset_number,'item',e.item,'replacement_on',e.replacement_on,'replacement_cost',e.replacement_cost,'condition',e.condition) order by e.replacement_on nulls last) from public.rj_issued_equipment e where e.department_id=d and e.condition<>'Retired' and e.returned_on is null and public.rj_module(d,'inventory')),'[]'::jsonb),'inspections',coalesce((select jsonb_agg(jsonb_build_object('unit',u.unit_number,'date',i.inspected_at,'result',i.result) order by i.inspected_at desc) from public.rj_apparatus_inspections i join public.rj_apparatus u on u.id=i.apparatus_id and u.department_id=d where i.department_id=d and (i.inspected_at at time zone 'UTC')::date>=a and (i.inspected_at at time zone 'UTC')::date<b and public.rj_module(d,'inspections')),'[]'::jsonb),'maintenance',coalesce((select jsonb_agg(to_jsonb(v) order by v.date) from (select 'Work order'::text as source,o.title,(o.closed_at at time zone 'UTC')::date as date,o.cost from public.rj_maintenance_orders o where o.department_id=d and o.status='Resolved' and (o.closed_at at time zone 'UTC')::date>=a and (o.closed_at at time zone 'UTC')::date<b and public.rj_module(d,'maintenance') union all select 'Scheduled service',p.title,s.completed_on,s.cost from public.rj_maintenance_service s join public.rj_maintenance_plans p on p.id=s.plan_id and p.department_id=d where s.department_id=d and s.completed_on>=a and s.completed_on<b and public.rj_module(d,'maintenance')) v),'[]'::jsonb)) into result;
 return result;
end $$;

-- Preserve identity at recording time for new call attendance and verified training.
alter table public.rj_call_attendance add column identity_at_record text;
alter table public.rj_training_records add column identity_at_record text;
create function public.rj_capture_identity() returns trigger language plpgsql security definer set search_path='' as $$
declare d uuid;
begin
 if tg_table_name='rj_call_attendance' then d:=new.department_id;
 else select e.department_id into d from public.rj_training_events e where e.id=new.event_id;
 select coalesce((select r.representing_department from public.rj_training_rsvp r where r.event_id=new.event_id and r.user_id=new.user_id and public.rj_training_eligible(new.event_id,new.user_id,r.representing_department)),d) into d;
 end if;
 new.identity_at_record:=public.rj_identity(d,new.user_id); return new;
end $$;
revoke all on function public.rj_capture_identity() from public,anon,authenticated;
create trigger rj_capture_call_identity before insert on public.rj_call_attendance for each row execute function public.rj_capture_identity();
create trigger rj_capture_training_identity before insert on public.rj_training_records for each row execute function public.rj_capture_identity();
commit;
