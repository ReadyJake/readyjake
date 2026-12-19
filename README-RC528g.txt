READYJAKE — Beta II Pilot RC5.2.8g
Shared station announcement editor (incremental update after RC528f)

No new SQL required. This release uses the existing rj_station_message_status
and rj_station_notice RPCs already used by Communications. RC528c.sql is
included unchanged for deployments that have not yet installed that migration.

Deploy index.html, app.js, app-rc528g-*.js, station-test.html, about.html
and included artwork. Preserve existing config.js, push-config.js, manifest,
service worker, other assets and previous versioned JS. Do not serve SQL
or this README publicly. Refresh the officer app and station display.

Department Admin > Station displays > Manage station displays and
Communications > Station messaging now share the same editor. Each opens by
reading current station-display notices from Supabase. Both show the currently
published message and prefill the edit field. Publish and Clear affect all
registered station displays; Refresh current announcement retrieves current
server values and retains an unsaved draft. If active displays disagree, each
current message is shown instead of presenting one as universal. A failed read
does not permit a blind write. This preserves the existing permission checks
and station display polling interval.

Field test:
1. Publish an announcement in Communications.
2. Open Department Admin > Manage station displays. Confirm both the current
   published notice and the edit field show the same message.
3. Publish a different notice from Department Admin; open Communications and
   verify the new notice. Also confirm the station display updates.
4. Clear from one screen and confirm the other screen shows no announcement
   when reopened/refreshed. Test Refresh with an unsaved draft.
5. Recheck station QR test and operational attendance if desired.

The recent About-page station photo is included unchanged (only the About
footer release label was advanced). The RC528f QR domain and reader fixes
remain in place.

Validated: JavaScript syntax and simulated shared backend across both
announcement editors, publish/clear, refresh, draft preservation, mixed
display states, no active displays, read failure, and QR route regression.
Live Supabase and actual station display synchronization still require a
field test. No deployment was performed.
