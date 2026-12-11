begin;
-- Classify existing records without guessing their service affiliation.
alter table public.rj_issued_equipment
 add column service_section text not null default 'unclassified'
 check(service_section in ('fire','ems','shared','unclassified'));
alter table public.rj_stock
 add column service_section text not null default 'unclassified'
 check(service_section in ('fire','ems','shared','unclassified'));
grant insert(service_section), update(service_section) on public.rj_issued_equipment to authenticated;
grant insert(service_section), update(service_section) on public.rj_stock to authenticated;
-- Existing row-level security and equipment permissions remain in force.
commit;
