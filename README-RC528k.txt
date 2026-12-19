READYJAKE — Beta II Pilot RC5.2.8k
Global support / bug report (incremental update after RC528j)

No new SQL required. Original RC528c.sql is included unchanged for older
deployments that have not applied that migration.

Deploy index.html, app.js, app-rc528k-*.js, station-test.html, about.html,
how-to.html and included artwork. Preserve existing config.js,
push-config.js, manifest, service worker, other assets and previous versioned
JS. Do not serve SQL or README publicly. Refresh the app.

Support is now available throughout the signed-in member and admin app,
via a persistent header button beside the message bell. Existing footer
and My ReadyJake shortcuts open the same form. The current area is selected
automatically. The feedback form, My reports and Founder Dashboard queue
use the existing feedback RPCs. No automatic screenshots or logs are sent.
Selected in-app dialogs provide a support shortcut that keeps the original
dialog open; scanner cameras pause when opening support. Clinical report
forms, account recovery and station displays do not receive extra controls.
Signed-out users receive a link to the troubleshooting guide instead of an
anonymous feedback form. The How-to guide explains support access.

Official-domain invitations, station display ticker, QR improvements
and the existing About and How-to pages are retained.

Validated: JavaScript syntax, simulated context routing, modal support,
camera pause, department guard, exclusions, QR routing and markup checks.
Physical iPhone layout and live feedback submission require field testing.
No live deployment performed.
