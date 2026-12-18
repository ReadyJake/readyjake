ReadyJake — Beta II Pilot RC5.2.3 (RC523)
Neighbor department onboarding and pilot tracking

INSTALL
Back up your current deployment and Supabase database. Requires RC522 and
its prerequisites. Run RC523.sql in Supabase SQL Editor first. Deploy the
included index.html, app.js, versioned app-rc523-*.js, about.html and artwork
as one release. Keep existing config.js, push-config.js, manifest, service
worker, Cloudflare workers, other deployment files and older versioned
scripts. Do not publish README or SQL. Refresh and check RC5.2.3.

FOUNDER
My ReadyJake > Founder Dashboard > Beta II department rollout. Copy the
new department chief invitation and send it yourself. Existing registration,
department verification and administrator approvals remain in place. Review
verified department setup and checklist status. Start, pause or return a
pilot for setup, with a note where needed. The panel tracks rollout only;
changing status does not suspend or grant access, change billing or send
an automatic email or push notification.

DEPARTMENT ADMIN
Dept. Admin > Department setup assistant > Beta II pilot checklist.
Configure ranks/modules, copy a department-specific member invitation,
and approve membership requests normally. The invitation preselects a
verified department; it does not confer any access. At least one active
registered admin, one ordinary active registered non-admin member, and one
enabled module are required to request review. Department-managed profiles
are counted separately and do not qualify as registered testers.
Complete the five test confirmations, save progress and request review.
Saving edits to a submitted checklist withdraws the previous review request.
Founder sees the latest checklist and can mark the pilot as started.

LIVE PILOT CHECKS BEFORE ADDING NEIGHBOR DEPARTMENTS
- Confirm founder and department admin screens load, then review as founder.
- Test a new chief registration and independent department verification.
- Test an invited ordinary member (new and existing account), confirm email,
  request membership, and check account is restricted until approved.
- Test access from a different department and an ordinary member: no access
  to another department's checklist, or founder-only review functions.
- Verify checklist saves, stale revision rejection, required checks, review,
  pause and return. Check RLS/direct table access and anonymous denial.
- Test enabled modules, station display, scanner, notifications (if used),
  exports and feedback with test data. Keep existing emergency procedures
  and dispatch systems; don't enter real patient data during pilot.

Checks are administrator attestations, not independent verification or
operational safety certification. This release changes no emergency dispatch,
permissions, cron jobs, notifications, subscriptions or billing.
Locally checked JS syntax, invitation link/signup-hint behavior, release
consistency and ZIP integrity. Live Supabase migration and device tests
remain required before inviting additional departments.
