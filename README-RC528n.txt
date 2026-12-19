READYJAKE — Beta II Pilot RC5.2.8n
Attendance and QR navigation (incremental update after RC528m)

No new SQL required. Original RC528c.sql retained unchanged for older
deployments that have not applied it.

Deploy index.html, app.js, app-rc528n-*.js, station-test.html, about.html,
how-to.html and included artwork/icons. Preserve config.js, push-config.js,
manifest.json, sw.js, other assets, and previous versioned JS. Do not serve
SQL or README publicly.

Dashboard changes:
- Calendar remains in the top navigation, including for attendance-only
  departments; duplicate calendar link removed from the dashboard menu.
- Attendance opens existing meeting/work session attendance records
  directly when the attendance module is enabled. Schedule new sessions
  from Calendar. Existing records, manual attendance, and event QR
  generation remain available; nothing is deleted.
- Separate green Scan QR tile for training, meetings, work sessions and
  other eligible calendar events; red Scan QR tile for emergency incidents
  (Fire & EMS). Both launch the existing rear-camera scanner, allow manual
  link/code entry, enforce matching QR types, and preserve confirmation
  and server-side eligibility/verification. No automatic attendance
  submission. Station test scanning remains isolated.
- How-to guide updated with the new navigation.
- Brand and header polish retained.

Validation: JavaScript syntax, version guard, asset links and simulated
QR classification (all types, manual UUID entry, wrong-mode rejection,
duplicate keys, untrusted hosts, invalid tokens and station test isolation).
Live phone camera, database submission and visual layout still need field
verification. No live deployment performed.
