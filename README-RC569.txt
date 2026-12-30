ReadyJake RC569 — Inventory Checks
INSTALL
1. If not already applied, run RC568.sql and RC568a.sql. Then run RC569.sql
   in the Supabase SQL editor. Do not deploy the web update until SQL succeeds.
2. Deploy index.html, app.js, and the included app-rc569-*.js together.
   sw.js is unchanged. Keep other existing site files in place.
3. Refresh the app. Open Equipment inventory > Perform Inventory Checks.

WORKFLOW
- Choose an apparatus or Station / unassigned equipment.
- Tap an individual asset, choose Present or Not present, and if present
  explicitly select Serviceable, Needs repair, Out of service or Unknown.
- Toggle Change location to record a new compartment or station location.
  A check does not move an asset between apparatus; use the existing assignment
  editor for that. Optional notes may explain a discrepancy.
- Save returns to the selected apparatus list. Check history shows the server
  timestamp, signed-in member's recorded name, observations and location changes.
- Latest check statuses and today's progress are displayed on the list; the day
  and check timestamps use the device's local timezone.
- All active department members can record checks on non-member-issued assets.
  For equipment managers, present-item changes update the master asset in the same
  transaction. For other members, observations are retained and discrepancies
  flagged for review without changing the master inventory. Missing observations
  do not mark equipment serviceable or change its location.
- Retired assets, member-issued PPE and consumable stock quantities are excluded.
  Existing apparatus inspections and equipment management are unchanged.
- History preserves name/date/item snapshots on every check. No client update
  or delete rights to check records. RLS and department boundaries are retained.

VALIDATION
JS syntax, release alignment, and mocked DOM/RPC workflow verified: entry,
apparatus and station navigation, explicit condition, missing, location payload,
progress, timestamp/name, history, and empty units. Real browser testing was
unavailable; production Supabase SQL and live phone behavior require validation.
