READYJAKE — Beta II Pilot RC5.2.9b
Qualified operators with optional historical qualification date

Use Personnel & Training → Member roster → selected member → Apparatus
qualifications. Choose Qualified and authorized scope. Record the actual
qualification date if known; otherwise leave it blank. Neither a qualification
date nor historical training hours is required. An officer can record the
member's existing qualification without inventing historical information.
Optional expiration dates remain supported even if the original date is unknown.

There is no separate grandfathered status. Any RC529a grandfathered records
are converted to Qualified; their previously recorded recognition date is
preserved separately and not misrepresented as the course completion date.
Current qualification counts, scopes, expiration, retirement rules, officer
permissions, and the existing authorized beta self-review exception remain.
No training hours are added or altered.

DEPLOY
1. Back up Supabase. Run RC529b.sql. This combined non-destructive installer
   replaces RC529a and includes both missing apparatus/driver-training RPCs.
   Earlier RC528y, RC528z, or RC529a scripts are not needed, even if they have
   never been applied. Existing core RC528x schema is required. The verification
   result should show three true values. Stop and capture any SQL error.
2. Deploy index.html, app.js, app-rc529b-ee58223926c8.js, about.html, how-to.html,
   and station-test.html. Preserve config.js, push-config.js, sw.js, manifest,
   and earlier deployed versioned scripts. Do not publish SQL/README files.
3. Refresh ReadyJake; check RC5.2.9b. Confirm existing qualified operators
   can be marked Qualified and saved without a date or hours, and that the
   driving/equipment training breakdown remains unchanged.

LOCAL VALIDATION
Node syntax, matching release guard/hash, package integrity, simulated
qualified-without-date workflow and member access. Live database migration
and device testing remain outstanding.
