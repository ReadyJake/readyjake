READYJAKE BETA I — RELEASE CANDIDATE 1
Built from Alpha 0.14.5. Requires all previous migrations through 0.14.4.
1. Back up the database. Run migration.sql in Supabase SQL Editor.
2. Replace index.html and app.js only in existing GitHub deployment. Keep config.js, logo, icons, manifest, sw.js and hosting settings. Do not upload SQL to public website.
3. Run security-check.sql separately in Supabase; inspect results. This is diagnostic, not a certification.
4. Supabase Auth URL settings: keep current working Workers URL and explicitly allow password recovery and confirmation redirects for the actual deployed origin. Only add ReadyJake.com once HTTPS and routing work. Never expose service-role keys. Verify confirmation and password reset delivery.
5. Review preliminary privacy/terms notice (About, privacy & beta terms) before inviting testers. Add a real support contact, retention rules, legal entity and approved privacy terms before wider release.
6. Rotate the station display link that appeared in screenshots; revoke old display and register a new one.

LIVE GO/NO-GO TESTS (not performed in this build)
- Officer and ordinary member in Worcester, another member in a different test department, signed-out browser.
- Create event, RSVP, verify training, cancel and confirm correct notifications. Test direct forbidden writes from a non-officer account, not only hidden buttons.
- Cross-department reports, private messages, PDF minutes, documents, evidence, inventory, member records and direct RPC attempts must be denied unless intended sharing applies.
- Founder directory and delete RPCs denied to ordinary/admin accounts. Test deletion only with disposable empty accounts. Protect founder account.
- Revoke station display and verify feed denies old link. Test QR expiry and cancellation, no private notices on screen.
- Test password recovery, sign-out, registration confirmation and login on iPhone and desktop. Verify correct callback origin.
- Generate report, compare totals with source records, export CSV (including names with commas/quotes), print. Report uses UTC year, current active roster and current targets; external hosted training excluded, no membership-period denominator. Call participation is descriptive, not compliance. Maintenance totals can overlap; no accounting reconciliation. Unknown costs shown separately. Equipment list current, not historical. Existing forecast remains in inventory.
- Verify backup and restore procedure, support route and policy approval. Do not use for emergency dispatch, live accountability, or patient information.

LOCAL CHECKS: JS syntax, HTML ID checks, ZIP integrity. SQL reviewed against prior migrations but not executed against PostgreSQL or Supabase; live permission verification outstanding. No production domain or hosting changes were made.
