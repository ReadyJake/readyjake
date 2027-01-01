ReadyJake RC584 — Department Readiness & Action Center
Baseline RC583 Compact Weather. No new SQL required. Keep previous migrations.
Deploy index.html, app.js, the matching app-rc584-*.js and sw.js together,
preserving the existing config and other assets.

The existing Officer's Dashboard launch button is now Department Readiness &
Action Center, available to authorized officers on the department dashboard.
No duplicate dashboard is added. Eight possible section buttons:
- Response readiness: current total responders, general staffing target,
  each configured incident-type qualification target, missing availability.
  Refreshes every 15 seconds while the action center is open. Existing
  cross-trained qualification counting is unchanged. An independent target
  is not a simultaneous crew assignment.
- Apparatus readiness: out-of-service and limited units, recorded restrictions,
  inspection/follow-up queue and direct apparatus links.
- Equipment readiness: replacement dates, inspections, recorded discrepancies,
  unknown/missing checks, and direct inventory and check links.
- Personnel readiness: expired and upcoming qualifications, unknown
  expiration dates, apparatus qualification expiration and annual training
  progress, with existing member directory/readiness/review links.
- Member development: Fire, EMS and shared tracks, awaiting approval and
  target date review, with the existing development workspace.
- Administrative tasks: training, incident, qualification review and open
  maintenance queue counts. Urgent orders are a subset, not added to totals.
- Activity & events: existing activity, calendar and upcoming events.
- Department tools: reminders, officer directory, imports and reports
  (where authorized).

Only enabled and permitted sections and actions appear. Data is read from
existing Supabase RPCs under their existing permissions. Missing counts
remain unknown, and empty/incomplete feeds do not imply department readiness.
Red = action required; amber = review/upcoming; gray = incomplete/unavailable;
green = no recorded flags for the visible indicators. Neutral links handle
activity and department tools. Static records are snapshot-based; use Refresh
for updated counts. No status establishes operational clearance or safety.

Validation: JavaScript syntax, matched release assets, ZIP integrity,
simulated rendering/navigation, cross-trained responder counts, stale and
missing source handling, independent command-feed failure, action counts,
queue/section links, and role/module visibility. Actual Supabase and live
iPhone layout not tested.
