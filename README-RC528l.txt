READYJAKE — Beta II Pilot RC5.2.8l
Unified brand update (incremental update after RC528k)

No new SQL required. Original RC528c.sql is included unchanged for older
deployments that have not applied that migration.

Deploy index.html, app.js, app-rc528l-*.js, station-test.html, about.html,
how-to.html, readyjake-brand-rc528l.webp and icon-180.png, icon-192.png,
icon-512.png. Preserve config.js, push-config.js, manifest.json, sw.js,
other assets and previous versioned JS. Do not serve SQL or README publicly.

New brand: gold ReadyJake wordmark within red banner, motto and realistic
Jake medallion on navy blue, with transparent background. Used on the
signed-out welcome, signed-in header, station board, station QR test,
About page and How-to guide. Compact header sizing. Department-specific
branding remains unaffected. Original heritage art retained in package.

The gold/red framed RJ helmet app icon is supplied at 180, 192 and 512px
under the existing icon filenames for existing manifest compatibility.
Refresh after deployment. Existing installed shortcuts can retain old
icons until the OS refreshes them or the shortcut is reinstalled. The
manifest and service worker were not included in the source package and
have not been changed; preserve them and check cache behavior on deployment.

No changes to database, support workflow, permissions or operational logic.
No live deployment performed.
