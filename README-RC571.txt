READYJAKE RC571 — WORKFLOW CONSOLIDATION

INSTALL
Deploy index.html, app.js and the included versioned app-rc571-*.js together.
Keep all other existing site files. Service worker is unchanged. No additional
SQL is required if the preceding ReadyJake updates, including RC569, are
installed. Refresh/reopen the app after deployment.

CHANGES
- Mobile sticky navigation compacts while scrolling, restores at top; all
  main navigation, support, notifications and staffing remain accessible.
- Dashboard quick actions: inventory check, apparatus inspection, deficiency
  reporting, when enabled. Existing emergency and activity QR buttons retained.
- Apparatus roster and selected-unit workspace, inspection, assigned equipment,
  maintenance and service history, qualified operators (where authorized).
- Inventory progress and filters are based on the latest check for the current
  apparatus assignment and local calendar day, not a new shift/check session.
  Save and next skips checks already performed today, but traditional rechecks
  remain available. Condition/location and checker/time records retained.
- An explicitly confirmed maintenance request can be opened after saving a
  failed or missing check; existing orders are shown if visible. No automatic
  work order, service status override, or approval occurs.
- Officer's Dashboard outstanding items open filtered queues, with direct
  paths to specific assets, apparatus, work orders, training or incident
  attendance. Existing qualification-review route retained.
- RC570 unified attendance and RC569b quick-look notes retained.

VALIDATION
JavaScript syntax, release/hash consistency, ZIP integrity and mock UI/data
tests (inventory including save-and-next, attendance, and filtered officer
queues). Production Supabase permissions, complete deployed workflow and iPhone
rendering have not been tested. Verify with normal member and officer accounts
before wider rollout.
