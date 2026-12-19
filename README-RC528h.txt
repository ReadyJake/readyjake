READYJAKE — Beta II Pilot RC5.2.8h
Compact one-line scrolling station announcement (incremental update after RC528g)

No new SQL required. RC528c.sql is unchanged and included only for deployments
that have not applied that previous migration.

Deploy index.html, app.js, app-rc528h-*.js, station-test.html, about.html
and included artwork. Preserve existing config.js, push-config.js, manifest,
service worker, other assets and previous versioned JS. Do not serve SQL
or README publicly. Refresh the officer app and station display.

Station display: the announcement panel is now one horizontal line with
an inline label, continuously scrolling message, and compact Pause/Resume
control. The notice loops at a measured, readable speed; it is not truncated
and multiline input is displayed as a single line. The full existing message
and editor are retained; no sentence-count limit is applied to stored text.
Reduced-motion preferences disable automatic animation and allow horizontal
scrolling. Empty notices remove the row.

The announcement is rendered independently from the QR/alerts and station
details; unchanged notices retain their scrolling position through unrelated
ten-second board refreshes. When the notice changes, it starts its new loop.
Offline, revoked, or unavailable station feeds clear the ticker as before.
Attendance QR cards and readiness alerts retain priority above the notice.

Field test: publish a short announcement, then a long one; confirm the display
is one line, the text scrolls continuously, and Pause/Resume works. Change
the apparatus status and confirm the unchanged ticker does not restart.
Clear the announcement and confirm it disappears. Recheck station display QR.

Recent About page with Worcester Fire & Rescue photo and all 528g shared
announcement-editor improvements are included, along with RC528f QR fixes.

Validated: JS syntax, simulated ticker measurement and lifecycle, pause/resume,
normal board refresh preservation, notice changes, clearing, connection loss,
revocation, shared editor and attendance QR routing regressions. The actual
station monitor layout and animation still require field verification; no live
deployment was performed.
