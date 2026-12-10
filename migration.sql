begin;
alter table public.rj_training_events
add column if not exists description text not null default '' check (length(description) <= 4000);
grant insert (description), update (description) on public.rj_training_events to authenticated;
commit;
