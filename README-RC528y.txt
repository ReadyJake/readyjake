READYJAKE — Beta II Pilot RC5.2.8y
Apparatus qualifications in member profiles

Personnel & Training → Member roster → select member → Apparatus qualifications.
The actual department apparatus roster is used, including unique unit IDs.
Record In training, Qualified or Revoked, select Drive only, Operate equipment
only or Drive and operate, enter the qualification date (required for Qualified),
optional renewal/expiration date, and notes/limitations/evidence. A qualified
record past its expiration displays Expired. Retired apparatus history remains
visible but is excluded from the qualified count and cannot be reauthorized.
An unrecorded unit is not a qualification. Equipment service status is separate
from member qualification. Replacing a unit does not transfer qualifications.

Members can view their own records in Member profile, grouped by department.
Department administrators and officers with Qualification review permission
can view and edit the selected member's department records, including managed
members. Both Personnel and Apparatus modules must be enabled.
Self-authorization is blocked except for the existing server-authorized RC514a
beta exception; self-review requires a note. Changes are audited with before
and after details. Concurrent edits are rejected and require a fresh record.
This is a record of department authorization, not a certification process.

DEPLOY
1. Back up Supabase; assuming RC528x and the preceding migrations are already
   installed, run RC528y.sql only. Do not rerun previous SQL unnecessarily.
2. Deploy index.html, app.js, app-rc528y-70d09ea84f3f.js, about.html,
   how-to.html and station-test.html. The About page includes the December 21
   budget forecasting update plus the new qualifications feature.
   Preserve existing config.js, push-config.js, sw.js, manifest and prior
   deployed scripts. Do not publish SQL or README files.
3. Refresh ReadyJake. Confirm RC5.2.8y appears. Choose a department with both
   modules enabled and record a test authorization for an actual member/unit.
   Verify the member sees the record, and a non-officer cannot edit (including
   direct RPC attempts). Verify another department cannot read/write the record.
   Test independent self-review and the authorized beta exception, if configured.
   Verify an expired record and a retired unit are not counted as qualified.
   Do not enter fictitious qualifications in operational member records.

VALIDATION
Node syntax, matched versioned script/hash, simulated DOM tests of officer and
read-only UI, qualification/expiry/retired logic, required fields, save payload
and refresh. The actual browser binary was unavailable in the workspace.
Live Supabase migration and device tests have not been performed.
