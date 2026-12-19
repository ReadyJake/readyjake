READYJAKE — Beta II Pilot RC5.2.8d
Dedicated station test QR scanner (incremental update after RC528c)

No new SQL is required if RC528c.sql has already been applied. If RC528c has
not been installed, use the included UNCHANGED RC528c.sql once after RC528
and its prerequisites.

Deploy index.html, app.js, app-rc528d-*.js, station-test.html, about.html
and included artwork. Preserve existing config.js, push-config.js, manifest,
service worker, other assets and previous versioned JS. Do not serve SQL
or README publicly. Refresh the officer app and station display.

Dept. Admin > Station displays > Manage station displays > Station QR test:
1. Push test QR (five minutes). Wait for the station display to refresh.
   Operational attendance QR codes still take priority.
2. Open Scan test QR beside Push test QR. Allow rear camera access if asked.
3. Aim at the TEST ONLY QR on the station display. A valid QR shows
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

Validated: JavaScript syntax, test-link parsing, simulated rear-camera
decoding, successful and unsuccessful RPC results, and no attendance
routing in test mode. Real iOS/Android camera and live Supabase verification
remain to be tested after deployment. No live deployment performed.
