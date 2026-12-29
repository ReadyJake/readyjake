-- OPTIONAL read-only diagnostic, not a new migration.
-- Run in Supabase SQL Editor only if Response Availability reports an error.
select component, installed
from (values
 ('RC552 availability table',to_regclass('public.rj552_current') is not null),
 ('RC552 availability plans table',to_regclass('public.rj552_plans') is not null),
 ('RC552 snapshot function',to_regprocedure('public.rj552_snapshot(uuid)') is not null),
 ('RC552 update function',to_regprocedure('public.rj552_set(uuid,text,integer)') is not null),
 ('RC553 staffing target table',to_regclass('public.rj553_targets') is not null),
 ('RC553 analytics function',to_regprocedure('public.rj553_intel(uuid)') is not null),
 ('RC554 staffing snapshot function',to_regprocedure('public.rj554_snapshot(uuid)') is not null)
) as checks(component,installed);
