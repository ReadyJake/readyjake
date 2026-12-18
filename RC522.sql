-- ReadyJake RC522 — private beta feedback and founder review.
-- No operational record updates, push notifications, or cron changes.
begin;
create table if not exists public.rj522_feedback (
 id uuid primary key default gen_random_uuid(),
 reporter_id uuid references auth.users(id) on delete set null,
 department_id uuid references public.departments(id) on delete set null,
 department_label text,
 request_id uuid not null,
 kind text not null check (kind in ('bug','feature','question')),
 severity text not null check (severity in ('blocking','major','minor','not_applicable')),
 area text not null check (area in ('account','calendar','training','personnel','inventory','apparatus','incidents','communications','reporting','station','branding','other')),
 device text not null check (device in ('iphone','ipad','android','windows','mac','other','unspecified')),
 release text not null check (char_length(release) between 1 and 32),
 title text not null check (char_length(title) between 3 and 120),
 details text not null check (char_length(details) between 10 and 2000),
 status text not null default 'new' check (status in ('new','reviewing','planned','resolved','closed')),
 response text not null default '' check (char_length(response)<=1500),
 revision integer not null default 0 check (revision>=0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 updated_by uuid references auth.users(id) on delete set null,
 unique(reporter_id,request_id),
 check ((kind='bug' and severity<>'not_applicable') or (kind<>'bug' and severity='not_applicable'))
);
alter table public.rj522_feedback enable row level security;
revoke all on public.rj522_feedback from public,anon,authenticated;
create index if not exists rj522_feedback_reporter_time on public.rj522_feedback(reporter_id,created_at desc,id desc);
create index if not exists rj522_feedback_time on public.rj522_feedback(created_at desc,id desc);
create index if not exists rj522_feedback_status_time on public.rj522_feedback(status,created_at desc,id desc);

create or replace function public.rj522_founder()
returns boolean language sql stable security definer set search_path to '' as $$
 select auth.uid() is not null and exists(select 1 from public.platform_founders where user_id=auth.uid())
$$;

-- Request UUID prevents duplicated reports on retried submissions.
-- User may submit account/onboarding feedback without a department.
create or replace function public.rj522_submit(
 d uuid, req uuid, k text, sev text, ar text, dev text, rel text, t text, body text
) returns uuid language plpgsql security definer set search_path to '' as $$
declare
 u uuid:=auth.uid();
 dept_name text;
 existing uuid;
 result uuid;
begin
 if u is null or not exists(select 1 from auth.users where id=u) then
  raise exception 'Sign in to submit feedback' using errcode='42501';
 end if;
 if req is null or k is null or k not in ('bug','feature','question')
 or sev is null or (k='bug' and sev not in ('blocking','major','minor'))
 or (k<>'bug' and sev<>'not_applicable')
 or ar is null or ar not in ('account','calendar','training','personnel','inventory','apparatus','incidents','communications','reporting','station','branding','other')
 or dev is null or dev not in ('iphone','ipad','android','windows','mac','other','unspecified')
 or rel is null or char_length(rel) not between 1 and 32 or rel !~ '^[A-Za-z0-9 ._-]+$'
 or t is null or char_length(btrim(t)) not between 3 and 120
 or body is null or char_length(btrim(body)) not between 10 and 2000 then
  raise exception 'Check feedback type, title and description';
 end if;
 if d is not null then
  select x.name into dept_name from public.departments x
  join public.memberships m on m.department_id=x.id
  where x.id=d and x.verified and x.archived_at is null
   and m.user_id=u and m.status='active';
  if not found then raise exception 'Department access unavailable' using errcode='42501'; end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,522));
 select id into existing from public.rj522_feedback where reporter_id=u and request_id=req;
 if found then return existing; end if;
 if (select count(*) from public.rj522_feedback where reporter_id=u and created_at>=now()-interval '1 hour')>=10
 or (select count(*) from public.rj522_feedback where reporter_id=u and created_at>=now()-interval '24 hours')>=30 then
  raise exception 'Feedback limit reached. Please wait before sending more reports';
 end if;
 insert into public.rj522_feedback(reporter_id,department_id,department_label,request_id,kind,severity,area,device,release,title,details)
 values(u,d,dept_name,req,k,sev,ar,dev,rel,btrim(t),btrim(body))
 returning id into result;
 return result;
end $$;

-- Member visibility is limited to their own reports and founder replies.
create or replace function public.rj522_my_feedback()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
 if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
 return coalesce((
  select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id desc)
  from (
   select id,department_label,kind,severity,area,device,release,title,details,
    status,response,created_at,updated_at
   from public.rj522_feedback
   where reporter_id=auth.uid()
   order by created_at desc,id desc limit 50
  ) x
 ),'[]'::jsonb);
end $$;

-- Founder-only aggregate counts. No report content exposed.
create or replace function public.rj522_counts()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
 if not public.rj522_founder() then raise exception 'Founder access required' using errcode='42501'; end if;
 return jsonb_build_object(
  'new',(select count(*) from public.rj522_feedback where status='new'),
  'reviewing',(select count(*) from public.rj522_feedback where status='reviewing'),
  'planned',(select count(*) from public.rj522_feedback where status='planned'),
  'resolved',(select count(*) from public.rj522_feedback where status='resolved'),
  'closed',(select count(*) from public.rj522_feedback where status='closed')
 );
end $$;

-- Keyset pagination; only founder can see cross-department reports.
create or replace function public.rj522_queue(s text default 'open', before_at timestamptz default null, before_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare data jsonb; n integer;
begin
 if not public.rj522_founder() then raise exception 'Founder access required' using errcode='42501'; end if;
 if s is null or s not in ('open','all','new','reviewing','planned','resolved','closed')
 or ((before_at is null)<>(before_id is null)) then raise exception 'Invalid feedback filter'; end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id desc),'[]'::jsonb) into data
 from (
  select f.id,f.department_label,f.kind,f.severity,f.area,f.device,f.release,f.title,
   f.details,f.status,f.response,f.revision,f.created_at,f.updated_at,
   coalesce(p.display_name,case when f.reporter_id is null then 'Former account' else 'Registered account' end) reporter
  from public.rj522_feedback f
  left join public.profiles p on p.id=f.reporter_id
  where (s='all' or (s='open' and f.status in ('new','reviewing','planned')) or f.status=s)
  and (before_at is null or (f.created_at,f.id)<(before_at,before_id))
  order by f.created_at desc,f.id desc limit 26
 ) x;
 n:=jsonb_array_length(data);
 if n>25 then data:=data-25; end if;
 return jsonb_build_object('items',data,'has_more',n>25,'counts',public.rj522_counts());
end $$;

-- Replies are visible only to the report author and founder, not department admins.
-- Revision guards prevent two review sessions overwriting each other.
create or replace function public.rj522_review(x uuid, expected integer, next_status text, reply text)
returns integer language plpgsql security definer set search_path to '' as $$
declare next_revision integer;
begin
 if not public.rj522_founder() then raise exception 'Founder access required' using errcode='42501'; end if;
 if expected is null or expected<0 or next_status is null
 or next_status not in ('new','reviewing','planned','resolved','closed')
 or reply is null or char_length(btrim(reply))>1500 then raise exception 'Invalid review'; end if;
 update public.rj522_feedback f set status=next_status,response=btrim(reply),
  revision=f.revision+1,updated_at=now(),updated_by=auth.uid()
 where f.id=x and f.revision=expected
 returning revision into next_revision;
 if not found then raise exception 'Report changed or unavailable. Refresh the review queue'; end if;
 return next_revision;
end $$;

revoke all on function public.rj522_founder(),public.rj522_submit(uuid,uuid,text,text,text,text,text,text,text),
 public.rj522_my_feedback(),public.rj522_counts(),public.rj522_queue(text,timestamptz,uuid),
 public.rj522_review(uuid,integer,text,text) from public,anon,authenticated;
grant execute on function public.rj522_submit(uuid,uuid,text,text,text,text,text,text,text),
 public.rj522_my_feedback(),public.rj522_counts(),public.rj522_queue(text,timestamptz,uuid),
 public.rj522_review(uuid,integer,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
