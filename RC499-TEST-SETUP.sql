-- DO NOT run on production. Fictional-patient test project only.
-- Replace the three placeholder UUID strings with real test-project IDs before running.
-- A department is not enabled until a database administrator explicitly configures it.
-- Use separate accounts for the designated officer, EMS director and test responders.
begin;
insert into rj_clinical.leads(department_id,user_id,role) values
 ('REPLACE_DEPARTMENT_UUID'::uuid,'REPLACE_OFFICER_UUID'::uuid,'designated_officer'),
 ('REPLACE_DEPARTMENT_UUID'::uuid,'REPLACE_EMS_DIRECTOR_UUID'::uuid,'ems_director');
insert into rj_clinical.settings(department_id,test_enabled)
values ('REPLACE_DEPARTMENT_UUID'::uuid,true)
on conflict(department_id) do update set test_enabled=true;
commit;
-- To disable access again (preserves all records):
-- update rj_clinical.settings set test_enabled=false where department_id='YOUR_DEPARTMENT_UUID'::uuid;
