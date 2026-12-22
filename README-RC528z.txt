READYJAKE — Beta II Pilot RC5.2.8z
Driving and equipment training hours in member profiles

Open Personnel & Training → Member roster → select a member →
Driving & equipment training. Members see their own totals in Member profile.
Department admins and training/qualification officers can record dated completed
training (including historical entries for retired units). Independent review
is required for one's own record except RC514a's existing beta exception, which
requires evidence notes. Both Personnel and Apparatus modules must be enabled.

Categories: Driving, pump operations, hydraulic rescue tools (Jaws of Life),
aerial/ladder, saws, portable pumps, rope/technical rescue, SCBA and Other
(custom equipment/activity name required). Driving requires the specific unit;
other activities can be tied to a unit or portable equipment without a unit.
Enter hours and minutes (1 minute–24 hours per dated activity), instruction
details and optional instructor. Year and lifetime totals show driving,
equipment, individual category and apparatus breakdowns. Record actual allocated
time only; do not count overlapping minutes in multiple categories.

This is supplemental specialized training tracking, NOT additional credit
in the existing general training attendance/verified training hours. It does
not automatically confer an apparatus qualification. Incorrect log entries
can be voided with a reason; the original stays in the history, excluded from
totals. Record a corrected entry afterward. All writes are officer-authorized
and audited. The unit's historical ID and label are retained.

DEPLOY
1. Back up Supabase. If RC528y is already installed, run RC528z.sql only.
   If running RC528x, run RC528y.sql first, then RC528z.sql. Both are in the zip.
2. Deploy index.html, app.js, app-rc528z-322394133db0.js, about.html, how-to.html,
   and station-test.html. Preserve config.js, push-config.js, sw.js, manifest
   and earlier deployed versioned scripts. Do not publish SQL or README files.
3. Confirm RC5.2.8z. Test unit-specific driving, pump and portable equipment
   records using a test member/department. Check period totals, other category,
   void + re-entry, independent review and read-only member views. Verify
   another department cannot read/write the records. Do not use fictional
   training data in operational profiles.

LOCAL VALIDATION
Node syntax; release guard and versioned script hash; simulated DOM tests
for year/lifetime totals, unit/category totals, void exclusion, required
fields, add/void RPC payloads and member read-only access.
Actual live Supabase schema execution and phone testing remain outstanding.
