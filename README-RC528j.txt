READYJAKE — Beta II Pilot RC5.2.8j
Official-domain invitation links (incremental update after RC528i)

No new SQL required. Original RC528c.sql is included unchanged for older
deployments that have not applied that migration.

Deploy index.html, app.js, app-rc528j-*.js, station-test.html, about.html,
how-to.html and included artwork. Preserve existing config.js,
push-config.js, manifest, service worker, other assets and previous versioned
JS. Do not serve SQL or README publicly. Refresh the app.

Department member invitations and founder/administrator invitations now
always generate URLs at https://app.readyjake.com/ regardless of the domain
used by the officer who generates the invitation. Member invitations retain
register=1 and the join_department UUID. Founder invitations retain register=1.
Membership approval and department verification remain unchanged.
Existing old invitation messages are not rewritten; copy a fresh invitation.

All RC528i help, RC528h station ticker and RC528f QR improvements are retained.
Validated: JavaScript syntax and simulated invitation generation from the old
Cloudflare worker, official domain and public aliases; member/administrator
links, registration hints and invalid-ID handling. Live signup and email
confirmation remain to be field-tested. No live deployment performed.
