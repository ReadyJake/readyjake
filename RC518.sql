-- RC518: administrator-only, append-only bulk migration of historical records.
begin;
set local lock_timeout='10s';

create table if not exists public.rj518_import_history (
 id uuid primary key default gen_random_uuid(),
 department_id uuid not null references public.departments(id) on delete cascade,
 actor uuid references public.profiles(id) on delete set null,
 category text not null,
 imported_at timestamptz not null default now(),
 inserted integer not null check(inserted>=0),
 skipped integer not null check(skipped>=0)
);
create table if not exists public.rj518_setup_contact (
 department_id uuid primary key references public.departments(id) on delete cascade,
 contact_name text not null default '',
 contact_email text not null default '',
 contact_phone text not null default '',
 updated_at timestamptz not null default now()
);
alter table public.rj518_setup_contact enable row level security;
revoke all on public.rj518_setup_contact from public,anon,authenticated;
alter table public.rj518_import_history enable row level security;
revoke all on public.rj518_import_history from public,anon,authenticated;

create or replace function public.rj518_admin(d uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null
 and exists(select 1 from public.memberships m where m.department_id=d and m.user_id=auth.uid() and m.status='active' and m.role='admin')
 and exists(select 1 from public.departments t where t.id=d and t.verified and t.archived_at is null)
$$;

-- Exact UUID, display name, or radio identifier; ambiguous references must be resolved.
create or replace function public.rj518_member(d uuid, ref text)
returns uuid language plpgsql stable security definer set search_path='' as $$
declare ids uuid[];
begin
 select array_agg(m.user_id) into ids from public.memberships m join public.profiles pr on pr.id=m.user_id
 where m.department_id=d and m.status='active' and
 (m.user_id::text=lower(btrim(ref)) or lower(btrim(pr.display_name))=lower(btrim(ref))
 or (nullif(btrim(coalesce(m.radio_id,'')),'') is not null and lower(btrim(m.radio_id))=lower(btrim(ref))));
 if coalesce(cardinality(ids),0)<>1 then raise exception 'Member reference is missing, inactive, or ambiguous; use the member UUID'; end if;
 return ids[1];
end $$;

create or replace function public.rj518_date(v text)
returns date language plpgsql immutable set search_path='' as $$
begin
 if coalesce(v,'')='' then return null; end if;
 if v !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Dates must use YYYY-MM-DD'; end if;
 return v::date;
end $$;

-- Shared validation, duplicate checks and commit operation. No public direct access.
create or replace function public.rj518_row(d uuid,k text,r jsonb,write_row boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
<<rowvars>>
declare
 u uuid; rid uuid; target uuid; rr uuid[]; names text[];
 n text; t text; pr text; c text; x text; z text; kind text; ident text; radio text; serial text;
 dt date; expires date; st timestamptz; en timestamptz; mins integer; y integer;
 line_key text; duplicate boolean:=false;
begin
 if jsonb_typeof(r) is distinct from 'object' then raise exception 'Invalid row'; end if;
 -- All cells must be strings (CSV), and have bounded length.
 if exists(select 1 from jsonb_each(r) f where jsonb_typeof(f.value)<>'string' or length(f.value#>>'{}')>4000)
 then raise exception 'Invalid CSV cell'; end if;
 if k='personnel' then
  n:=btrim(coalesce(r->>'name','')); radio:=btrim(coalesce(r->>'radio_id','')); t:=btrim(coalesce(r->>'rank',''));
  if length(n) not between 2 and 100 or length(radio)>24 or length(coalesce(r->>'phone',''))>80 or length(coalesce(r->>'email',''))>254 then raise exception 'Invalid name or contact fields'; end if;
  dt:=public.rj518_date(r->>'joined_on');
  if dt>current_date then raise exception 'Join date is in the future'; end if;
  if t<>'' then
   select array_agg(a.id) into rr from public.ranks a where a.department_id=d and not a.archived and lower(btrim(a.name))=lower(t);
   if coalesce(cardinality(rr),0)<>1 then raise exception 'Rank is not an unambiguous active rank; configure ranks first'; end if;
   rid:=rr[1];
  end if;
  line_key:=jsonb_build_array(k,lower(n))::text;
  duplicate:=exists(select 1 from public.memberships m join public.profiles p on p.id=m.user_id where m.department_id=d and lower(btrim(p.display_name))=lower(n));
  if not duplicate and radio<>'' and exists(select 1 from public.memberships m where m.department_id=d and lower(btrim(m.radio_id))=lower(radio) and m.status='active') then raise exception 'Radio ID already belongs to another active member'; end if;
  if not duplicate and write_row then perform public.rj511_add_member(d,n,rid,radio,dt,coalesce(r->>'phone',''),coalesce(r->>'email','')); end if;

 elsif k='certifications' then
  u:=public.rj518_member(d,r->>'member');
  t:=btrim(coalesce(r->>'title','')); pr:=btrim(coalesce(r->>'issuer','')); c:=coalesce(r->>'category','');
  ident:=btrim(coalesce(r->>'credential_number','')); dt:=public.rj518_date(r->>'earned_on');
  expires:=public.rj518_date(r->>'expires_on'); x:=coalesce(nullif(r->>'expiry_kind',''),'unknown');
  if length(t) not between 1 and 150 or length(pr) not between 1 and 150 or length(ident)>150
  or c not in ('Fire','EMS','Rescue','Driver/Operator','Instructor','Other') or x not in ('unknown','none','date')
  or (x='date' and expires is null) or (x<>'date' and expires is not null) or dt>current_date or expires<dt
  then raise exception 'Invalid certification fields or dates'; end if;
  line_key:=jsonb_build_array(k,u,lower(t),lower(pr),lower(ident),dt,expires,x)::text;
  duplicate:=exists(select 1 from public.rj_qualifications q where q.department_id=d and q.user_id=u and lower(btrim(q.title))=lower(t)
   and lower(btrim(q.issuer))=lower(pr) and lower(btrim(coalesce(q.credential_number,'')))=lower(ident)
   and q.earned_on is not distinct from dt and q.expires_on is not distinct from expires and q.expiry_kind=x);
  if not duplicate and write_row then perform public.rj_submit_qualification(d=>d,u=>u,c=>c,t=>t,i=>pr,num=>ident,earned=>dt,k=>x,expiry=>expires,n=>coalesce(r->>'notes','')); end if;

 elsif k='training' then
  u:=public.rj518_member(d,r->>'member'); t:=btrim(coalesce(r->>'title','')); pr:=btrim(coalesce(r->>'provider',''));
  dt:=public.rj518_date(r->>'completed_on'); mins:=nullif(r->>'minutes','')::integer;
  if length(t) not between 1 and 150 or length(pr) not between 1 and 150 or dt is null or dt>current_date or mins is null or mins not between 1 and 1440 then raise exception 'Invalid training title, provider, completed date or minutes'; end if;
  line_key:=jsonb_build_array(k,u,lower(t),lower(pr),dt,mins)::text;
  duplicate:=exists(select 1 from public.rj_manual_training q where q.department_id=d and q.user_id=u and lower(btrim(q.title))=lower(t) and lower(btrim(q.provider))=lower(pr) and q.completed_on=dt and q.minutes=mins);
  if not duplicate and write_row then perform public.rj_enter_manual(d=>d,people=>array[u],t=>t,p=>pr,dt=>dt,m=>mins,notes=>coalesce(r->>'description',''),historical=>true); end if;

 elsif k='apparatus' then
  ident:=btrim(coalesce(r->>'unit_number','')); n:=btrim(coalesce(r->>'name','')); kind:=btrim(coalesce(r->>'kind',''));
  y:=nullif(r->>'model_year','')::integer; x:=coalesce(nullif(r->>'status',''),'Unknown');
  mins:=coalesce(nullif(r->>'inspection_interval','')::integer,7);
  if length(ident) not between 1 and 80 or length(n) not between 1 and 150 or length(kind) not between 1 and 150
  or (y is not null and y not between 1800 and extract(year from current_date)::integer+1)
  or x not in ('Unknown','In service','Limited service','Out of service','Retired') or mins not between 1 and 365
  then raise exception 'Invalid unit, model year, status or inspection interval'; end if;
  line_key:=jsonb_build_array(k,lower(ident))::text;
  duplicate:=exists(select 1 from public.rj_apparatus a where a.department_id=d and lower(btrim(a.unit_number))=lower(ident));
  if not duplicate and nullif(btrim(coalesce(r->>'vin','')),'') is not null and exists(select 1 from public.rj_apparatus a where a.department_id=d and lower(btrim(a.vin))=lower(btrim(r->>'vin'))) then raise exception 'VIN already in apparatus records'; end if;
  if not duplicate and write_row then
   insert into public.rj_apparatus(department_id,unit_number,name,kind,model_year,manufacturer,model,vin,plate,station,inspection_interval,notes,status)
   values(d,ident,n,kind,y,coalesce(r->>'manufacturer',''),coalesce(r->>'model',''),coalesce(r->>'vin',''),coalesce(r->>'plate',''),coalesce(r->>'station',''),mins,coalesce(r->>'notes',''),x);
  end if;

 elsif k='equipment' then
  ident:=btrim(coalesce(r->>'asset_number','')); n:=btrim(coalesce(r->>'item','')); serial:=btrim(coalesce(r->>'serial_number',''));
  radio:=btrim(coalesce(r->>'barcode_value','')); x:=coalesce(nullif(r->>'condition',''),'Unknown'); z:=coalesce(nullif(r->>'service_section',''),'unclassified');
  dt:=public.rj518_date(r->>'replacement_on'); expires:=public.rj518_date(r->>'inspection_due');
  if length(ident) not between 1 and 150 or length(n) not between 1 and 150 or length(serial)>150 or length(radio)>150
  or x not in ('Unknown','Serviceable','Needs repair','Out of service','Retired') or z not in ('fire','ems','shared','unclassified')
  then raise exception 'Equipment item and unique asset number required; check condition and section'; end if;
  line_key:=jsonb_build_array(k,lower(ident))::text;
  duplicate:=exists(select 1 from public.rj_issued_equipment a where a.department_id=d and lower(btrim(a.asset_number))=lower(ident));
  if not duplicate and exists(select 1 from public.rj_issued_equipment a where a.department_id=d and ((serial<>'' and lower(btrim(a.serial_number))=lower(serial)) or (radio<>'' and lower(btrim(a.barcode_value))=lower(radio)))) then raise exception 'Serial or barcode already in inventory'; end if;
  if not duplicate and write_row then
   insert into public.rj_issued_equipment(department_id,user_id,item,asset_number,barcode_value,serial_number,category,manufacturer,model,size,location,replacement_on,inspection_due,condition,service_section,notes)
   values(d,null,n,ident,radio,serial,coalesce(nullif(r->>'category',''),'Other'),coalesce(r->>'manufacturer',''),coalesce(r->>'model',''),coalesce(r->>'size',''),coalesce(r->>'location',''),dt,expires,x,z,coalesce(r->>'notes',''));
  end if;

 elsif k='incidents' then
  ident:=btrim(coalesce(r->>'incident_number','')); kind:=btrim(coalesce(r->>'kind','')); x:=coalesce(nullif(r->>'call_category',''),'unclassified');
  -- Explicit UTC offset required, no timezone guessing.
  if coalesce(r->>'started_at','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2})?(Z|[+-][0-9]{2}:[0-9]{2})$'
  or (coalesce(r->>'ended_at','')<>'' and r->>'ended_at' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2})?(Z|[+-][0-9]{2}:[0-9]{2})$') then raise exception 'Use ISO timestamp with timezone offset or Z'; end if;
  st:=(r->>'started_at')::timestamptz; en:=nullif(r->>'ended_at','')::timestamptz;
  if length(ident) not between 1 and 150 or length(kind) not between 1 and 150 or length(coalesce(r->>'run_number',''))>80
  or x not in ('fire','ems','both','unclassified') or st>now()-interval '24 hours' or en<st or en>now()
  or coalesce(nullif(r->>'cancelled',''),'false') not in ('true','false') then raise exception 'Invalid incident fields; historical incidents must be at least 24 hours old'; end if;
  line_key:=jsonb_build_array(k,lower(ident))::text;
  duplicate:=exists(select 1 from public.rj_calls a where a.department_id=d and lower(btrim(a.incident_number))=lower(ident));
  if not duplicate and write_row then
   insert into public.rj_calls(department_id,incident_number,run_number,kind,call_category,started_at,ended_at,cancelled,created_by)
   values(d,ident,nullif(r->>'run_number',''),kind,x,st,en,coalesce(nullif(r->>'cancelled',''),'false')::boolean,auth.uid());
  end if;

 elsif k='incident_attendance' then
  u:=public.rj518_member(d,r->>'member'); ident:=btrim(coalesce(r->>'incident_number',''));
  select array_agg(a.id) into rr from public.rj_calls a where a.department_id=d and lower(btrim(a.incident_number))=lower(ident) and not a.cancelled and a.started_at<=now();
  if coalesce(cardinality(rr),0)<>1 then raise exception 'Incident missing, cancelled, future or ambiguous'; end if;
  target:=rr[1]; x:=coalesce(r->>'assignment',''); mins:=nullif(r->>'minutes','')::integer;
  if x not in ('Scene','Station','Standby','Other') or (mins is not null and mins not between 0 and 10080) then raise exception 'Invalid attendance assignment or minutes'; end if;
  line_key:=jsonb_build_array(k,target,u)::text;
  duplicate:=exists(select 1 from public.rj_call_attendance a where a.call_id=target and a.department_id=d and a.user_id=u);
  if not duplicate and write_row then perform public.rj_record_call(c=>target,u=>u,a=>x,m=>mins,remove_entry=>false); end if;

 elsif k='sessions' then
  t:=btrim(coalesce(r->>'title','')); kind:=btrim(coalesce(r->>'kind','')); mins:=nullif(r->>'minutes','')::integer;
  if coalesce(r->>'starts_at','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2})?(Z|[+-][0-9]{2}:[0-9]{2})$' then raise exception 'Use ISO timestamp with timezone offset or Z'; end if;
  st:=(r->>'starts_at')::timestamptz;
  if length(t) not between 1 and 150 or kind not in ('meeting','work') or mins is null or mins not between 1 and 1440 or st>now()-interval '24 hours' then raise exception 'Historical session requires meeting/work, title, date at least 24 hours old and 1–1440 minutes'; end if;
  line_key:=jsonb_build_array(k,kind,lower(t),extract(epoch from st))::text;
  duplicate:=exists(select 1 from public.rj_sessions a where a.department_id=d and lower(btrim(a.title))=lower(t) and a.kind::text=rowvars.kind and a.starts_at=st);
  if not duplicate and write_row then perform public.rj_create_session(d=>d,k=>kind,t=>t,dt=>st,m=>mins,n=>coalesce(r->>'description','')); end if;

 elsif k='session_attendance' then
  u:=public.rj518_member(d,r->>'member'); target:=nullif(r->>'session_id','')::uuid;
  if not exists(select 1 from public.rj_sessions a where a.id=target and a.department_id=d and not a.cancelled and a.starts_at<=now()) then raise exception 'Session not found, cancelled or future; use the exported session ID'; end if;
  line_key:=jsonb_build_array(k,target,u)::text;
  duplicate:=exists(select 1 from public.rj_session_attendance a where a.session_id=target and a.user_id=u);
  if not duplicate and write_row then perform public.rj_back_attendance(e=>target,people=>array[u]); end if;

 else raise exception 'Unsupported import type';
 end if;
 return jsonb_build_object('key',line_key,'status',case when duplicate then 'duplicate' else 'ready' end);
end $$;

create or replace function public.rj518_import(d uuid,k text,rows jsonb,apply_changes boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r jsonb; info jsonb; results jsonb:='[]'::jsonb; seen text[]:=array[]::text[];
 radios text[]:=array[]::text[]; vins text[]:=array[]::text[]; serials text[]:=array[]::text[]; barcodes text[]:=array[]::text[];
 lineno integer:=1; ok integer:=0; skipped integer:=0; errors integer:=0; modkey text; v text;
begin
 if not public.rj518_admin(d) then raise exception 'Department administrator required'; end if;
 modkey:=case k when 'personnel' then null when 'certifications' then 'personnel' when 'training' then 'training_records'
 when 'apparatus' then 'apparatus' when 'equipment' then 'inventory' when 'incidents' then 'calls'
 when 'incident_attendance' then 'calls' when 'sessions' then 'attendance' when 'session_attendance' then 'attendance' else 'invalid' end;
 if modkey='invalid' or (modkey is not null and not coalesce(public.rj_module(d,modkey),false)) then raise exception 'Enable the appropriate module before importing'; end if;
 if apply_changes is null or jsonb_typeof(rows) is distinct from 'array' or jsonb_array_length(rows) not between 1 and 250 or octet_length(rows::text)>2000000 then raise exception 'Import 1 to 250 rows, up to 2 MB'; end if;
 -- Serializes RC518 batches and shares the existing managed-member creation lock.
 if apply_changes then
  perform pg_advisory_xact_lock(hashtextextended(d::text,511));
  -- Prevent a concurrent manual insertion between duplicate check and recording.
  -- Lock only the target category and use a bounded lock wait.
  perform set_config('lock_timeout','5s',true);
  case k
   when 'personnel' then lock table public.memberships in share row exclusive mode;
   when 'certifications' then lock table public.rj_qualifications in share row exclusive mode;
   when 'training' then lock table public.rj_manual_training in share row exclusive mode;
   when 'apparatus' then lock table public.rj_apparatus in share row exclusive mode;
   when 'equipment' then lock table public.rj_issued_equipment in share row exclusive mode;
   when 'incidents' then lock table public.rj_calls in share row exclusive mode;
   when 'incident_attendance' then lock table public.rj_call_attendance in share row exclusive mode;
   when 'sessions' then lock table public.rj_sessions in share row exclusive mode;
   when 'session_attendance' then lock table public.rj_session_attendance in share row exclusive mode;
  end case;
 end if;
 for r in select value from jsonb_array_elements(rows) loop
  lineno:=lineno+1;
  begin
   info:=public.rj518_row(d,k,r,false);
   if info->>'key'=any(seen) then raise exception 'Repeated identity or record in this file; remove the duplicate line'; end if;
   seen:=array_append(seen,info->>'key');
   if info->>'status'='duplicate' then skipped:=skipped+1;
   else
    if k='personnel' then
     v:=lower(btrim(coalesce(r->>'radio_id','')));
     if v<>'' and v=any(radios) then raise exception 'Repeated radio ID in this file'; end if;
     if v<>'' then radios:=array_append(radios,v); end if;
    elsif k='apparatus' then
     v:=lower(btrim(coalesce(r->>'vin','')));
     if v<>'' and v=any(vins) then raise exception 'Repeated VIN in this file'; end if;
     if v<>'' then vins:=array_append(vins,v); end if;
    elsif k='equipment' then
     v:=lower(btrim(coalesce(r->>'serial_number','')));
     if v<>'' and v=any(serials) then raise exception 'Repeated serial number in this file'; end if;
     if v<>'' then serials:=array_append(serials,v); end if;
     v:=lower(btrim(coalesce(r->>'barcode_value','')));
     if v<>'' and v=any(barcodes) then raise exception 'Repeated barcode in this file'; end if;
     if v<>'' then barcodes:=array_append(barcodes,v); end if;
    end if;
    if apply_changes then
     info:=public.rj518_row(d,k,r,true);
    end if;
    if info->>'status'='duplicate' then skipped:=skipped+1; else ok:=ok+1; end if;
   end if;
   results:=results||jsonb_build_array(jsonb_build_object('row',lineno,'status',info->>'status'));
  exception when others then
   if apply_changes then raise exception 'Import rolled back, CSV row %: %',lineno,sqlerrm; end if;
   errors:=errors+1;
   results:=results||jsonb_build_array(jsonb_build_object('row',lineno,'status','error','message',left(sqlerrm,400)));
  end;
 end loop;
 if apply_changes then
  insert into public.rj518_import_history(department_id,actor,category,inserted,skipped) values(d,auth.uid(),k,ok,skipped);
  insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'bulk CSV import',jsonb_build_object('category',k,'inserted',ok,'skipped',skipped));
 end if;
 return jsonb_build_object('ready',ok,'skipped',skipped,'errors',errors,'rows',results,'committed',apply_changes);
end $$;

create or replace function public.rj518_history(d uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.rj518_admin(d) then raise exception 'Department administrator required'; end if;
 return coalesce((select jsonb_agg(to_jsonb(z) order by z.imported_at desc) from (
 select h.category,h.imported_at,h.inserted,h.skipped from public.rj518_import_history h where h.department_id=d order by h.imported_at desc limit 100) z),'[]'::jsonb);
end $$;

-- Export stable identifiers without private contact details.
create or replace function public.rj518_references(d uuid,k text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb;
begin
 if not public.rj518_admin(d) then raise exception 'Department administrator required'; end if;
 if k='members' then
  select coalesce(jsonb_agg(jsonb_build_object('member',m.user_id,'display_name',p.display_name,'radio_id',m.radio_id) order by p.display_name,m.user_id),'[]'::jsonb)
  into v from public.memberships m join public.profiles p on p.id=m.user_id where m.department_id=d and m.status='active';
 elsif k='sessions' and public.rj_module(d,'attendance') then
  select coalesce(jsonb_agg(jsonb_build_object('session_id',s.id,'title',s.title,'starts_at',s.starts_at,'kind',s.kind) order by s.starts_at),'[]'::jsonb)
  into v from public.rj_sessions s where s.department_id=d and not s.cancelled and s.starts_at<=now();
 elsif k='incidents' and public.rj_module(d,'calls') then
  select coalesce(jsonb_agg(jsonb_build_object('incident_number',c.incident_number,'started_at',c.started_at,'kind',c.kind) order by c.started_at),'[]'::jsonb)
  into v from public.rj_calls c where c.department_id=d and not c.cancelled and c.started_at<=now();
 elsif k='ranks' then
  select coalesce(jsonb_agg(jsonb_build_object('rank',r.name) order by r.sort_order),'[]'::jsonb) into v from public.ranks r where r.department_id=d and not r.archived;
 else raise exception 'Reference list unavailable';
 end if;
 return v;
end $$;

create or replace function public.rj518_contact(d uuid,n text,e text,p text,save boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb;
begin
 if not public.rj518_admin(d) then raise exception 'Department administrator required'; end if;
 if save is null then raise exception 'Invalid request'; end if;
 if save then
  if length(coalesce(n,''))>100 or length(coalesce(e,''))>254 or length(coalesce(p,''))>80 then raise exception 'Contact fields too long'; end if;
  insert into public.rj518_setup_contact(department_id,contact_name,contact_email,contact_phone)
  values(d,btrim(coalesce(n,'')),btrim(coalesce(e,'')),btrim(coalesce(p,'')))
  on conflict(department_id) do update set contact_name=excluded.contact_name,contact_email=excluded.contact_email,contact_phone=excluded.contact_phone,updated_at=now();
  insert into public.audit_log(department_id,actor,action,detail) values(d,auth.uid(),'department setup contact updated','{}'::jsonb);
 end if;
 select jsonb_build_object('name',c.contact_name,'email',c.contact_email,'phone',c.contact_phone) into v from public.rj518_setup_contact c where c.department_id=d;
 return coalesce(v,'{}'::jsonb);
end $$;

revoke all on function public.rj518_admin(uuid),public.rj518_member(uuid,text),public.rj518_date(text),public.rj518_row(uuid,text,jsonb,boolean),public.rj518_import(uuid,text,jsonb,boolean),public.rj518_history(uuid),public.rj518_references(uuid,text),public.rj518_contact(uuid,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.rj518_import(uuid,text,jsonb,boolean),public.rj518_history(uuid),public.rj518_references(uuid,text),public.rj518_contact(uuid,text,text,text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
