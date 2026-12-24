ReadyJake RC5.4.0 — clearer customer report editing
Install on top of RC539. No new SQL or database migration required.

Field Operations > Fire Service Reports > Open saved report.
For an approved report eligible for corrections, the former Return to draft
button is now Edit / make changes. Confirm that approval will be withdrawn,
correct the report, save the draft, preview and approve it again.
The existing officer access, approval withdrawal RPC, revision and audit
mechanisms are unchanged. Previously distributed PDFs are not recalled.
The linked-report hint and how-to guide use the new button label.

Deploy these release files together:
  index.html
  app.js
  app-rc540-cf63798fd0f1.js
  about.html
  how-to.html
  station-test.html
Keep existing config.js, push-config.js, service worker, manifest, images,
older deployed versioned scripts and other hosting files. Do not publish
SQL or README files. Reload RC5.4.0.

Local checks: JavaScript syntax, version/hash alignment, archive integrity,
unchanged report correction RPC and eligibility condition, unchanged SQL.
No live deployment or phone testing performed.
