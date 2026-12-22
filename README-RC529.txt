READYJAKE — Beta II Pilot RC5.2.9
Apparatus and equipment training breakdown in Training records

Open Personnel & Training → Training records → Apparatus & equipment training
breakdown. Select the department and, if authorized for training or
qualifications, choose a member from that department. Members without the
officer permission can only view their own records. This uses the exact same
RC528z ledger as the member profile, including its existing server-side
permissions, self-review exception and officer entry/void controls.

Select a calendar year or Lifetime. Driving and equipment operating hours,
category totals, per-apparatus totals with category breakdown, portable/no-unit
equipment and named equipment/activity detail totals are shown. The operator
training CSV contains the active detailed records for the selected member,
department and period; voided entries are excluded. No duplicated training
hours are created. General verified training/annual requirement totals remain
unchanged, because a specialized entry may describe an already logged general
training session. All RC528z functionality in member profiles remains available.

DEPLOY
1. No new SQL migration is required for RC529 if RC528z is installed.
   If still running RC528x, run RC528y.sql, then RC528z.sql. If running RC528y,
   run RC528z.sql only. Both required prior migrations are included.
2. Deploy index.html, app.js, app-rc529-bd280121378b.js, about.html, how-to.html
   and station-test.html. Preserve config.js, push-config.js, sw.js, manifest
   and prior deployed versioned scripts. Do not publish SQL or README files.
3. Confirm RC5.2.9. Open Training records and the new breakdown menu. Compare
   a member's same period and department with their member profile. Confirm
   regular members see only their own records, officers can choose authorized
   department members, and CSV excludes voided entries.

VALIDATION
Node syntax, release guard/hash, package integrity, prior simulated ledger
tests and simulated Training menu department/member selector testing.
Live Supabase and device testing not performed.
