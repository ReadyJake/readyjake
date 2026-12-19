READYJAKE — Beta II Pilot RC5.2.8f
Approved QR origin fix (incremental update after RC528e)

No new SQL is required if RC528c.sql has already been applied. If RC528c has
not been installed, use the included UNCHANGED RC528c.sql once after RC528
and its prerequisites.

Deploy index.html, app.js, app-rc528f-*.js, station-test.html, about.html
and included artwork. Preserve existing config.js, push-config.js, manifest,
service worker, other assets and previous versioned JS. Do not serve SQL
or README publicly. Refresh the officer app and station display.

Dept. Admin > Station displays > Manage station displays > Station QR test:
1. Push test QR (five minutes). Wait for the station display to refresh.
   Operational attendance QR codes still take priority.
2. Open Scan test QR beside Push test QR. Allow rear camera access if asked.
3. Aim at the enlarged TEST ONLY QR on the station display. Keep its white
   margin visible. Move a little closer or farther so the camera focuses.
   The preview reports actual capture resolution, active readers, and
   frames checked. A valid QR shows
   “Station QR test successful. No attendance recorded.” The camera stops.
4. If the camera is unavailable, paste the full station test link and
   select Verify test link. To repeat, use Start rear camera.
5. Stop test QR, scan or paste the previous test link again, and confirm
   that it reports expired/stopped/unrecognized.
6. Try a real calendar, training, meeting or call QR in the dedicated
   test scanner. It must reject the code without recording attendance.
   The normal calendar/attendance scanner remains for real events.

Verification checks whether the test token is still active using the
existing read-only boolean RPC. It does not create an event, attendance,
incident, or member record, send phone notifications, or verify the
department identity of the display. No new backend objects are needed.

Camera changes: rear-camera capture requests 1920×1080; full-frame and
center-crop decoding preserve QR pixels; native reader, jsQR, and ZXing
are independent fallbacks. Software readers still run when native detects
nothing. The scanner pauses the camera when the page is hidden. The test
display QR is enlarged, while operational QR display sizing is unchanged.

RC528f: a verified screenshot from the station contained a test link on
app.readyjake.com. That exact hostname is now accepted by both scanners,
while unapproved external hosts remain blocked. Test URLs are still kept
separate from operational attendance. No new SQL.

Validated: JavaScript syntax, screenshot QR payload parsing, simulated camera frames, decoder fallback
routing (native no match and native error), expiration/error status, no
attendance routing in test mode, and normal calendar QR routing.
Actual camera focus, CDN decoder load and decoding on an iPhone, and
live Supabase verification still require a real device test. No live
deployment performed.
