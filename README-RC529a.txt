READYJAKE — Beta II Pilot RC5.2.9a
Grandfathered apparatus authorizations and database setup repair

Open Personnel & Training → Member roster → select member →
Apparatus qualifications → Record / Edit qualification.
Choose "Grandfathered — existing authorization" and select Drive only,
Operate equipment only or Drive and operate. Choose optional recognition
date (defaults to today), optional renewal and notes. No historical training
hours or original qualification date are required; no hours are created.
The recorded recognition date is the date of departmental recognition,
not an invented historical training completion date. Current grandfathered
records count as qualified. Expired or retired records do not count.
Department qualification officers retain authority; independent review is
required for one's own record, except the existing authorized RC514a beta
self-review exception (evidence note required). If the optional exception
function is absent, self-review is denied, not enabled for other accounts.

DATABASE REPAIR / DEPLOY
Your screenshot showed: "Could not find the function public.rj528y_list(d, u)
in the schema cache." This means PostgREST could not see that RPC; the
earlier migration may not have been installed or the schema cache was stale.
1. Back up Supabase. Paste and run all of RC529a.sql in the SQL Editor.
   This single transactional installer creates/updates both apparatus
   qualification and operator training database functions and tables,
   including the new grandfathered status. It preserves existing rows.
   It assumes the existing ReadyJake core schema is installed (RC528x).
   The final verification result should show three true values.
   No need to run RC528y or RC528z separately; doing so afterward can
   downgrade function behavior. If SQL fails, stop and capture the exact error.
2. Deploy index.html, app.js, app-rc529a-593470feba44.js, about.html,
   how-to.html and station-test.html. Preserve config.js, push-config.js,
   sw.js, manifest and earlier deployed versioned scripts. Do not publish
   SQL or README files.
3. Refresh ReadyJake and verify RC5.2.9a. Open the member roster, confirm
   both sections load, and recognize an already-authorized member for
   a specific unit. Check its qualified count and unchanged training hours.

Checks: syntax, version guard/hash, package integrity, simulated UI workflow
confirmed no historical date required, default recognition date, current
grandfathered count, expiry, retired exclusion, read-only member access and
missing-RPC error detection. SQL has not been executed on live Supabase and
device testing remains outstanding.
