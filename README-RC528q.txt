READYJAKE — Beta II Pilot RC5.2.8q
Mobile startup fit (incremental update after RC528p)

- Fit the mobile app to the available device width with responsive signed-in
  navigation, flexible logo, and full-size support/message button targets.
- Prevent horizontal page overflow; wide tables and preformatted content can
  scroll independently.
- Keep editable fields and selects at least 16px on small screens to reduce
  iOS Safari focus-triggered zoom.
- Retain normal initial scale and pinch zoom for accessibility.
- Desktop/station layouts, branding, attendance QR, and database logic retained.

No new SQL required. Deploy index.html, app.js, app-rc528q-*.js,
about.html, how-to.html and station-test.html. Keep config.js, push-config.js,
manifest.json, sw.js, other assets and prior versioned scripts.
Do not serve README or SQL publicly.

Static validation only: release guard, matching hashed JS, operational code
comparison, local asset references and archive integrity. A real iPhone
home-screen launch and orientation/focus testing remain necessary. If the
installed PWA preserves an old zoom level, pinch back to normal or close and
reopen after deploying the new release. Browser zoom is not disabled.
