-- ReadyJake RC521: department-controlled CSV exports and export packets.
-- No writes to operational records; only audit entries for successful exports.
-- Apply after RC520. Patient-care, messages, notes, credentials and files excluded.
begin;
create or replace function public.rj521_admin(d uuid)
returns boolean language sql stable security definer set search_path to '' as $$
 select auth.uid() is not null and exists(
  select 1 from public.memberships m join public.departments t on t.id=m.department_id
  where m.department_id=d and m.user_id=auth.uid() and m.status='active'
   and m.role='admin' and t.verified and t.archived_at is null
 )
$$;
create or replace function public.rj521_catalog(d uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
 if not public.rj521_admin(d) then raise exception 'Department administrator required' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('key',v.k,'title',v.title,'dated',v.dated) order by v.ord)
 from (values
  (1,'roster','Member roster',false,null::text),
  (2,'training','Training records',true,'training_records'),
  (3,'certifications','Certifications and qualifications',false,'personnel'),
  (4,'incidents','Incident register',true,'calls'),
  (5,'incident_attendance','Incident attendance',true,'calls'),
  (6,'sessions','Meetings and work sessions',true,'attendance'),
  (7,'session_attendance','Meeting and work session attendance',true,'attendance'),
  (8,'calendar_attendance','Department calendar attendance',true,'training_calendar'),
  (9,'equipment','Individual equipment and electronics',false,'inventory'),
  (10,'stock','Stock and consumables',false,'inventory'),
  (11,'apparatus','Apparatus roster',false,'apparatus'),
  (12,'inspections','Apparatus inspection history',true,'inspections'),
  (13,'maintenance_orders','Maintenance work orders',true,'maintenance'),
  (14,'maintenance_service','Completed maintenance service',true,'maintenance')
 ) v(ord,k,title,dated,module)
 where v.module is null or coalesce(public.rj_module(d,v.module),false)),'[]'::jsonb);
end $$;

create or replace function public.rj521_export(d uuid,k text,a date,b date)
returns jsonb language plpgsql security definer set search_path to '' set timezone to 'UTC' as $$
declare
 catalog jsonb; entry jsonb; data jsonb; col_list jsonb; n integer;
 lo timestamptz; hi timestamptz;
begin
 catalog:=public.rj521_catalog(d);
 select f.item into entry from jsonb_array_elements(catalog) as f(item) where f.item->>'key'=k;
 if entry is null then raise exception 'Export unavailable for this department' using errcode='42501'; end if;
 if coalesce((entry->>'dated')::boolean,false) then
  if a is null or b is null or a<date '1900-01-01' or b<a or b>current_date then
   raise exception 'Select a valid UTC date range ending today or earlier';
  end if;
  lo:=a::timestamp at time zone 'UTC'; hi:=(b+1)::timestamp at time zone 'UTC';
 end if;
 if k='roster' then
  col_list:=to_jsonb(array['member_id','name','rank','radio_id','membership_status','account_type','joined_on']::text[]);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into data from (
   select m.user_id as member_id,
          p.display_name as name,
          r.name as rank,
          m.radio_id as radio_id,
          m.status as membership_status,
          case when p.department_managed then 'Department-managed' else 'Registered' end as account_type,
          to_jsonb(m)->>'joined_on' as joined_on
   from public.memberships m join public.profiles p on p.id=m.user_id left join public.ranks r on r.department_id=m.department_id and r.id=m.rank_id
   where m.department_id=d and m.status in ('active','revoked')
   order by p.display_name,m.user_id limit 5001
  ) x;
 elsif k='training' then
  col_list:=to_jsonb(array['member_id','member','record_source','record_reference','completed_on','title','provider','minutes','status','verified_at']::text[]);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into data from (
   select z.member_id as member_id,
          z.member as member,
          z.record_source as record_source,
          z.record_reference as record_reference,
          z.completed_on as completed_on,
          z.title as title,
          z.provider as provider,
          z.minutes as minutes,
          z.status as status,
          z.verified_at as verified_at
   from (
 select m.user_id member_id,p.display_name member,'manual'::text record_source,m.id::text record_reference,m.completed_on,m.title,m.provider,m.minutes,m.status::text status,m.reviewed_at verified_at
 from public.rj_manual_training m join public.memberships x on x.department_id=m.department_id and x.user_id=m.user_id join public.profiles p on p.id=m.user_id
 where m.department_id=d and m.completed_on between a and b
 union all
 select r.user_id,p.display_name,'hosted',t.id::text,(t.starts_at at time zone 'UTC')::date,t.title,dept.name,r.minutes,'verified',r.verified_at
 from public.rj_training_records r join public.rj_training_events t on t.id=r.event_id
 join public.memberships x on x.department_id=t.department_id and x.user_id=r.user_id join public.profiles p on p.id=r.user_id
 join public.departments dept on dept.id=t.department_id
 where t.department_id=d and not t.cancelled and t.starts_at>=lo and t.starts_at<hi and coalesce(public.rj_module(d,'training_calendar'),false)
) z
   where true
   order by z.completed_on,z.member_id,z.record_source,z.record_reference limit 5001
  ) x;
 elsif k='certifications' then
  col_list:=to_jsonb(array['qualification_id','member_id','member','category','title','issuer','earned_on','expires_on','expiry_kind','status','reviewed_at']::text[]);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into data from (
   select q.id as qualification_id,
          q.user_id as member_id,
          p.display_name as member,
          q.category as category,
          q.title as title,
          q.issuer as issuer,
          q.earned_on as earned_on,
          q.expires_on as expires_on,
          q.expiry_kind as expiry_kind,
          q.status as status,
          q.reviewed_at as reviewed_at
   from public.rj_qualifications q join public.memberships m on m.department_id=q.department_id and m.user_id=q.user_id join public.profiles p on p.id=q.user_id
   where q.department_id=d
   order by p.display_name,q.id limit 5001
  ) x;
 elsif k='incidents' then
  col_list:=to_jsonb(array['incident_id','incident_number','run_number','kind','category','started_at','ended_at','cancelled']::text[]);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into data from (
   select c.id as incident_id,
          c.incident_number as incident_number,
          c.run_number as run_number,
          c.kind as kind,
          coalesce(c.call_category,c.dispatch_category,'unclassified') as category,
          c.started_at as started_at,
          c.ended_at as ended_at,
          c.cancelled as cancelled
   from public.rj_calls c
   where c.department_id=d and c.started_at>=lo and c.started_at<hi
   order by c.started_at,c.id limit 5001
  ) x;
 elsif k='incident_attendance' then
  col_list:=to_jsonb(array['incident_id','incident_number','started_at','member_id','member','assignment','minutes','incident_cancelled']::text[]);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into data from (
   select c.id as incident_id,
          c.incident_number as incident_number,
          c.started_at as started_at,
          r.user_id as member_id,
          coalesce(nullif(to_jsonb(r)->>'identity_at_record',''),p.display_name) as member,
          r.assignment as assignment,
          r.minutes as minutes,
          c.cancelled as incident_cancelled
   from public.rj_call_attendance r join public.rj_calls c on c.id=r.call_id and c.department_id=r.department_id join public.memberships m on m.department_id=r.department_id and m.user_id=r.user_id join public.profiles p on p.id=r.user_id
   where r.department_id=d and c.started_at>=lo and c.started_at<hi
   order by c.started_at,c.id,r.user_id limit 5001
  ) x;
 elsif k='sessions' then
  col_list:=to_jsonb(array['session_id','title','kind','starts_at','minutes','cancelled']::text[]);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into data from (
   select s.id as session_id,
          s.title as title,
          s.kind as kind,
          s.starts_at as starts_at,
          s.minutes as minutes,
          s.cancelled as cancelled
   from public.rj_sessions s
   where s.department_id=d and s.starts_at>=lo and s.starts_at<hi
   order by s.starts_at,s.id limit 5001
  ) x;
 elsif k='session_attendance' then
  col_list:=to_jsonb(array['session_id','title','kind','starts_at','member_id','member','source','recorded_at','cancelled']::text[]);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into data from (
   select s.id as session_id,
          s.title as title,
          s.kind as kind,
          s.starts_at as starts_at,
          r.user_id as member_id,
          p.display_name as member,
          to_jsonb(r)->>'source' as source,
          coalesce(to_jsonb(r)->>'created_at',to_jsonb(r)->>'recorded_at') as recorded_at,
          s.cancelled as cancelled
   from public.rj_session_attendance r join public.rj_sessions s on s.id=r.session_id join public.memberships m on m.department_id=s.department_id and m.user_id=r.user_id join public.profiles p on p.id=r.user_id
   where s.department_id=d and s.starts_at>=lo and s.starts_at<hi
   order by s.starts_at,s.id,r.user_id limit 5001
  ) x;
 elsif k='calendar_attendance' then
  col_list:=to_jsonb(array['event_id','title','category','starts_at','member_id','member','source','cancelled']::text[]);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into data from (
   select e.id as event_id,
          e.title as title,
          e.category as category,
          e.starts_at as starts_at,
          r.user_id as member_id,
          p.display_name as member,
          to_jsonb(r)->>'source' as source,
          e.cancelled as cancelled
   from public.rj_calendar_attendance r join public.rj_calendar_events e on e.id=r.event_id join public.memberships m on m.department_id=e.department_id and m.user_id=r.user_id join public.profiles p on p.id=r.user_id
   where e.department_id=d and e.audience='all' and e.starts_at>=lo and e.starts_at<hi
   order by e.starts_at,e.id,r.user_id limit 5001
  ) x;
 elsif k='equipment' then
  col_list:=to_jsonb(array['asset_id','item','asset_number','barcode','serial_number','category','service_section','manufacturer','model','size','condition','location','assigned_member_id','assigned_member','apparatus_unit','returned_on','replacement_on','inspection_due','electronic_id','purchased_on','battery_replace_on']::text[]);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into data from (
   select e.id as asset_id,
          e.item as item,
          e.asset_number as asset_number,
          e.barcode_value as barcode,
          e.serial_number as serial_number,
          e.category as category,
          e.service_section as service_section,
          e.manufacturer as manufacturer,
          e.model as model,
          e.size as size,
          e.condition as condition,
          e.location as location,
          m.user_id as assigned_member_id,
          p.display_name as assigned_member,
          ap.unit_number as apparatus_unit,
          e.returned_on as returned_on,
          e.replacement_on as replacement_on,
          e.inspection_due as inspection_due,
          to_jsonb(e)->>'electronic_id' as electronic_id,
          to_jsonb(e)->>'purchased_on' as purchased_on,
          to_jsonb(e)->>'battery_replace_on' as battery_replace_on
   from public.rj_issued_equipment e left join public.memberships m on m.department_id=e.department_id and m.user_id=e.user_id left join public.profiles p on p.id=m.user_id left join public.rj_apparatus ap on ap.id=e.apparatus_id and ap.department_id=e.department_id
   where e.department_id=d
   order by e.item,e.id limit 5001
  ) x;
 elsif k='stock' then
  col_list:=to_jsonb(array['stock_id','item','kind','service_section','size','model','location','unit','on_hand','on_order','minimum','target','expires_on','batch','archived']::text[]);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into data from (
   select s.id as stock_id,
          s.item as item,
          s.kind as kind,
          s.service_section as service_section,
          s.size as size,
          s.model as model,
          s.location as location,
          s.unit as unit,
          s.on_hand as on_hand,
          s.on_order as on_order,
          s.minimum as minimum,
          s.target as target,
          s.expires_on as expires_on,
          s.batch as batch,
          s.archived as archived
   from public.rj_stock s
   where s.department_id=d
   order by s.item,s.id limit 5001
  ) x;
 elsif k='apparatus' then
  col_list:=to_jsonb(array['apparatus_id','unit_number','name','kind','model_year','manufacturer','model','vin','plate','station','status','inspection_interval']::text[]);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into data from (
   select v.id as apparatus_id,
          v.unit_number as unit_number,
          v.name as name,
          v.kind as kind,
          v.model_year as model_year,
          v.manufacturer as manufacturer,
          v.model as model,
          v.vin as vin,
          v.plate as plate,
          v.station as station,
          v.status as status,
          v.inspection_interval as inspection_interval
   from public.rj_apparatus v
   where v.department_id=d
   order by v.unit_number,v.id limit 5001
  ) x;
 elsif k='inspections' then
  col_list:=to_jsonb(array['inspection_id','apparatus_id','unit_number','inspected_at','result','mileage','engine_hours','inspector_id','inspector']::text[]);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into data from (
   select i.id as inspection_id,
          i.apparatus_id as apparatus_id,
          v.unit_number as unit_number,
          i.inspected_at as inspected_at,
          i.result as result,
          i.mileage as mileage,
          i.engine_hours as engine_hours,
          m.user_id as inspector_id,
          p.display_name as inspector
   from public.rj_apparatus_inspections i join public.rj_apparatus v on v.id=i.apparatus_id and v.department_id=i.department_id left join public.memberships m on m.department_id=i.department_id and m.user_id=i.inspected_by left join public.profiles p on p.id=m.user_id
   where i.department_id=d and i.inspected_at>=lo and i.inspected_at<hi
   order by i.inspected_at,i.id limit 5001
  ) x;
 elsif k='maintenance_orders' then
  col_list:=to_jsonb(array['order_id','title','apparatus_unit','asset_number','priority','status','reported_at','closed_at']::text[]);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into data from (
   select o.id as order_id,
          o.title as title,
          v.unit_number as apparatus_unit,
          e.asset_number as asset_number,
          o.priority as priority,
          o.status as status,
          o.reported_at as reported_at,
          to_jsonb(o)->>'closed_at' as closed_at
   from public.rj_maintenance_orders o left join public.rj_apparatus v on v.id=o.apparatus_id and v.department_id=o.department_id left join public.rj_issued_equipment e on e.id=o.asset_id and e.department_id=o.department_id
   where o.department_id=d and o.reported_at>=lo and o.reported_at<hi
   order by o.reported_at,o.id limit 5001
  ) x;
 elsif k='maintenance_service' then
  col_list:=to_jsonb(array['service_id','completed_on','plan_id','title','apparatus_unit','vendor','cost']::text[]);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into data from (
   select s.id as service_id,
          s.completed_on as completed_on,
          s.plan_id as plan_id,
          p.title as title,
          v.unit_number as apparatus_unit,
          s.vendor as vendor,
          s.cost as cost
   from public.rj_maintenance_service s left join public.rj_maintenance_plans p on p.id=s.plan_id and p.department_id=s.department_id left join public.rj_apparatus v on v.id=p.apparatus_id and v.department_id=s.department_id
   where s.department_id=d and s.completed_on between a and b
   order by s.completed_on,s.id limit 5001
  ) x;

 else raise exception 'Unsupported export';
 end if;
 n:=jsonb_array_length(data);
 if n>5000 then raise exception 'Export exceeds 5,000 rows. Choose a shorter date range or contact support for a large snapshot.'; end if;
 if octet_length(data::text)>8000000 then raise exception 'Export exceeds size limit. Choose a shorter date range.'; end if;
 -- Recheck entitlement before returning. Successful data retrieval is audited.
 if not public.rj521_admin(d) then raise exception 'Department administrator required' using errcode='42501'; end if;
 insert into public.audit_log(department_id,actor,action,detail)
 values(d,auth.uid(),'department data export',jsonb_build_object('dataset',k,'rows',n,'from',a,'through',b));
 return jsonb_build_object('dataset',k,'title',entry->>'title','columns',col_list,'rows',data,'count',n,
  'from',case when (entry->>'dated')::boolean then a end,
  'through',case when (entry->>'dated')::boolean then b end,'as_of',now(),'timezone','UTC');
end $$;
revoke all on function public.rj521_admin(uuid),public.rj521_catalog(uuid),public.rj521_export(uuid,text,date,date) from public,anon,authenticated;
grant execute on function public.rj521_catalog(uuid),public.rj521_export(uuid,text,date,date) to authenticated;
notify pgrst,'reload schema';
commit;
