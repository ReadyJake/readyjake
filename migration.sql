begin;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('rj-evidence','rj-evidence',false,10485760,
 array['application/pdf','image/jpeg','image/png'])
on conflict (id) do update set public=false,
 file_size_limit=excluded.file_size_limit,
 allowed_mime_types=excluded.allowed_mime_types;

create or replace function public.rj_evidence_access(p text, writing boolean)
returns boolean
language plpgsql stable security definer set search_path=''
as $$
declare
 parts text[] := string_to_array(p,'/');
 rid uuid;
 owner_id uuid;
 dept uuid;
 st text;
 module_key text;
begin
 if auth.uid() is null or writing is null
 or cardinality(parts)<>3
 or parts[2] !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
 or parts[3] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}_[A-Za-z0-9_.-]{1,120}$'
 then return false; end if;
 rid:=parts[2]::uuid;
 if parts[1]='qualification' then
  select user_id,department_id,status into owner_id,dept,st
  from public.rj_qualifications where id=rid;
  module_key:='personnel';
 elsif parts[1]='training' then
  select user_id,department_id,status into owner_id,dept,st
  from public.rj_manual_training where id=rid;
  module_key:='training_records';
 else return false;
 end if;
 if owner_id is null then return false; end if;
 if writing then
  return st='pending' and public.rj_module(dept,module_key)
   and (public.is_admin(dept) or (owner_id=auth.uid() and public.is_member(dept)));
 end if;
 return owner_id=auth.uid() or
  (public.is_admin(dept) and public.rj_module(dept,module_key));
end $$;

revoke all on function public.rj_evidence_access(text,boolean)
from public,anon,authenticated;
grant execute on function public.rj_evidence_access(text,boolean) to authenticated;

create policy rj_evidence_read on storage.objects
for select to authenticated using (
 bucket_id='rj-evidence' and public.rj_evidence_access(name,false)
);
create policy rj_evidence_upload on storage.objects
for insert to authenticated with check (
 bucket_id='rj-evidence' and public.rj_evidence_access(name,true)
);
commit;
