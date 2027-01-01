ReadyJake RC576 — Member development
Baseline: RC575a Compact Dashboard; retains RC575 certificates and RC574 weather.
Install RC576.sql in Supabase SQL Editor before deploying the UI package.
Requires previously installed ReadyJake core and RC575a prerequisites.
Deploy index.html, app.js, the matching app-rc576-*.js and sw.js together.
Keep all other existing site assets, config.js, push config and prior migrations.

Where to find it:
  Dashboard > Personnel & training > Member development
  Training records > Member development
  Member profile > Member development
  Officer member profile > Member development
  Officer readiness pages: separate administrative development summary.

Enable the existing Training records module to use Member Development.
Training officers and administrators can create templates, assign active
members and mentors, manage dates, sign competencies and independently approve
completion. An assigned active mentor can review and sign only assigned mentees.
Members can submit evidence for their own competencies and view their records.
No self-sign-off or self-final-approval, even for an administrator.
Fire, EMS, and Shared tracks are separately filterable. Example templates:
  FIRE: probationary, interior, exterior, driver/pump operator
  EMS: responder orientation, skills maintenance, response-unit driver
  SHARED: new member orientation, officer development
Examples are editable and are not official qualification standards.
Track edits only affect future assignments. Existing snapshots retain their
original competency list. Archive templates instead of deleting records.
Completed and cancelled assignments remain visible in the status filter.

Final approval is a department development record ONLY. It does not add hours,
issue credentials, modify apparatus authorizations, assign response capability
roles, establish scope of practice or constitute operational clearance.
Do not enter patient identifiers into notes.

Validation: JS syntax, version/hash consistency, and mock RPC UI workflow
tested (EMS template, assign mentor, individual sign-offs, final approval,
member and mentor UI permissions). SQL has not been executed against live
Supabase; real multi-account authorization and device layout are not validated.

After installing:
1. Enable Training records, open Member development as training officer.
2. Create Fire and EMS example tracks; customize and assign to test members.
3. Sign in as a member to submit evidence. Sign in as assigned mentor to sign.
4. Verify another department cannot read or modify these records.
5. Verify an unrelated member cannot see others' records; a mentor cannot
   modify templates or finalize; an officer cannot approve their own track.
6. Confirm final approval is only offered after all competencies are signed.
7. Verify completed and archived trails remain visible and independent of
   template edits. Confirm existing training and readiness pages still load.
