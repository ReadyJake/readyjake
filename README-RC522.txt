ReadyJake Beta I — RC5.2.2 (RC522)
Beta tester feedback and in-app bug reporting

INSTALL
1. Back up current deployment and Supabase database. Apply RC521 if needed;
   run RC522.sql in Supabase SQL Editor. This migration creates the private
   feedback table and restricted RPCs. No operational records, cron schedules
   or phone notification settings are changed.
2. Deploy index.html, app.js, app-rc522-*.js, about.html and included artwork
   together. Retain config.js, push-config.js, manifest.json, service worker,
   Cloudflare workers and other existing files. Do not publish README/SQL.
   Preserve older versioned scripts during rollout.
3. Refresh app: release RC5.2.2.

MEMBER
My ReadyJake > Beta feedback / report a problem, or signed-in footer link.
Select bug, feature request or question; impact (bugs), app area, optional
device type, optional active department, title and reproduction steps.
Submit receives a reference. My reports displays latest 50 personal reports
and the founder's current reply/status; refresh to see new feedback.
Report requires a signed-in account. Account/setup feedback is allowed
without a department. Station displays remain read-only and cannot submit.
Use existing beta invitation contact if unable to sign in.

FOUNDER
My ReadyJake > Founder / Developer Dashboard > Beta feedback & bug reports.
New-count indicator, status filters, paginated review queue, reporter name,
department, release, description and optional private reply.
Statuses: New, Reviewing, Planned, Resolved, Closed.
The latest saved response is visible to the reporter only. No push notification
or email is sent automatically; users refresh My reports. No hidden internal
notes, screenshots, device IDs, automated logs or clinical data collection.
Reports are retained unless separately removed under an approved policy.

SECURITY
Table RLS enabled, no direct anonymous/authenticated table access.
All RPCs derive identity from authenticated session; only founder can read
cross-account queue or save reviews. Reporter can read their own submissions
even after changing departments. Department association requires active
verified membership. Rate limit 10/hour, 30/day per account and request UUID
idempotency to prevent retried duplicates. Founder revisions reject stale updates.
Do not include patient information, confidential incident data, passwords,
addresses or private member details; free-text content is not automatically
scrubbed. This is not an emergency or dispatch channel.

PILOT
- Sign in as Worcester member; submit test bug and feature request.
- Verify My reports receipt and status; force a retry, verify one report.
- Sign in as founder, filter, review and reply; member sees reply after refresh.
- Verify unrelated member and department admin cannot see the report or review it.
- Verify authenticated user without department can submit account feedback,
  inactive/cross-department context is rejected, anonymous requests are denied.
- Verify report queue pagination, stale revision rejection and rate limits.
- Confirm inventory barcode scanner, exports, QR, and station display unchanged.
- Run live tests before inviting additional departments. JavaScript syntax,
  mocked feedback submission/retry/status/reviewer flows and ZIP integrity
  tested locally; live Supabase migration and real devices not yet exercised.
