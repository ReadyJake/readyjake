READYJAKE — Beta II Pilot RC5.2.8i
How-to guide and onboarding polish (incremental update after RC528h)

No new SQL required. Original RC528c.sql is included unchanged only for
deployments that have not applied that previous migration.

Deploy index.html, app.js, app-rc528i-*.js, station-test.html, about.html,
NEW how-to.html, and included artwork. Preserve existing config.js,
push-config.js, manifest, service worker, other assets and earlier versioned
JS. Do not serve SQL or README publicly. Refresh the app and station display.

The new searchable, mobile-responsive How-to guide is available from:
- Login page: How to use ReadyJake.
- My ReadyJake > Account & administration: ReadyJake how-to guide.
- Dept. Admin > Department setup assistant: Administrator quick-start guide.
- App footer and public About navigation.
Authenticated app links open the static guide separately to preserve the
current app view. The guide itself does not require an account or read any
private department records. Actual operational actions remain in the
authenticated app and continue to enforce existing roles and permissions.

The guide covers department registration/verification, module configuration,
membership invitations/approval, Beta II pilot checklist, personal onboarding,
phone installation and notification test, calendar/RSVP, real attendance QR,
station display setup/announcements/test QR, incident attendance, equipment,
apparatus, communications, training/reporting/documents/permits, imports and
exports, troubleshooting and beta feedback. The print function expands all
topics. Not a dispatch or clinical documentation guide.

Phone installation help now points to the official app.readyjake.com address
rather than the old alpha worker address. The legal notice label now says
beta instead of alpha; the substantive policy wording was not changed.
Existing About-page station photograph and RC528h ticker are preserved.

Verification: JS syntax for app and guide, guide local links and fragment
targets, search/clear/print-state simulation, version/hash consistency,
preserved photo, and station ticker and QR routing regressions. Actual mobile
layout, deployed browser behavior and live database were not field-tested.
