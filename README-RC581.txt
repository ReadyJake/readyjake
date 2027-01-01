ReadyJake RC581 — Compact Staffing Analytics
Baseline RC580 Certification Editing. Existing RC579a and RC580 database
migrations remain in place; no new SQL is required.

Deploy index.html, app.js, matching app-rc581-*.js and sw.js together.
Keep the existing config, assets and installed migrations.

Readiness Intelligence now opens as a compact, responsive menu:
- Readiness index
- Response capabilities (includes named member coverage and apparatus drivers)
- Incident-type coverage (General, Structure Fire, EMS, Brush, Motor Vehicle/Rescue)
- Weekly heat map
- Historical demand & forecast (includes weekend trends)
- Member development, where authorized and enabled
- Configure staffing targets (department admins only; five separate target types)

One panel is visible at a time; Back buttons return to the menu. Staffing
target forms remain mounted, preserving drafts, validation, and save messages
when moving between categories. Refresh updates the read-only analytics without
discarding unsaved target fields. Existing permissions, analytics calculations,
named capability coverage, and independent target save RPCs remain unchanged.
Live Response Availability remains untouched.

Validation: JS syntax, asset hash and ZIP integrity; simulated section menu
navigation, five incident and target subsections, draft retention on navigation
and refresh, and existing target-save flow. Device rendering and live Supabase
were not tested.
