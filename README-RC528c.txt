READYJAKE — Beta II Pilot RC5.2.8c
Station QR push test (incremental update after RC528)

1. Back up the current database and deployment. Run RC528c.sql in Supabase
   SQL Editor first. The migration requires RC528 and earlier migrations.
2. Deploy index.html, app.js, app-rc528c-*.js, station-test.html, about.html
   and the included artwork. Keep the existing config.js, push-config.js,
   manifest, service worker, all other assets and previous versioned JS.
   Never serve this SQL or README publicly; do not replace the phone icons
   with new designs (included icons are unchanged).
3. Refresh the officer app and each station screen to RC5.2.8c.
4. Dept. Admin > Station displays > Manage station displays > Station QR test
   > Push test QR. The board checks for updates every 10 seconds.
5. The QR appears for five minutes or until Stop test QR. Active attendance
   QR codes have priority; the test will not display until those expire.
6. Scan the test with a phone camera and open the link. A valid scan shows
   "Station QR test successful" without sign-in or recording attendance.
   The test QR is not a phone push notification. The existing phone settings
   "Send test notification" option remains unchanged.
7. Stop test QR and verify that the board clears within a normal refresh.
   Scan the old test link again; it should show "Test expired or stopped".

Testing: JavaScript syntax checked; real QR, browser, database permissions,
and device behavior must still be validated during deployment. No production
database migration or Cloudflare deployment was performed.
