ReadyJake Beta I — RC5.2.0a (RC520a)
Inventory barcode scanner orientation fix, based on RC520.

- Wide barcode view (default): a compact horizontal, full-width live preview
  without the black sidebars caused by putting portrait video into a wide
  object-fit: contain box. The decoder reads the same visible central region.
- Full camera view: shows the complete camera frame in its native orientation;
  useful for QR labels, tall labels or when more context is needed.
- Camera is stopped when closing the scanner or backgrounding the app.
- Applies to inventory and communications/electronics for both lookup and
  associating a label. Attendance QR scanning is unchanged.
- No new Supabase SQL. If RC520's SQL has not yet been applied, use RC520.sql
  from the prior release for its Founder Dashboard diagnostics.

Deploy index.html, app.js, app-rc520a-*.js, about.html and included artwork at
their existing paths together. Retain existing config, manifest, service
workers, push configuration and other deployment files. Do not publish README.
Refresh the installed app; release should be RC5.2.0a.

Validation: JavaScript parse, crop geometry for portrait/landscape/full view,
release fingerprint, ZIP integrity, unchanged icons and attendance scanner.
Real iPhone/Android camera preview and barcode decode still need validation.
