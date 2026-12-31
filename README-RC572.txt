READYJAKE RC572 — SECTION DASHBOARDS / APPARATUS QR / CHECKLIST TEMPLATES

BASE: RC571b Checks Menu. Deploy index.html, app.js, and the matching
app-rc572-*.js together to the existing ReadyJake site. Keep all existing
assets/configuration and unrelated site files. sw.js is unchanged and
included for convenience. No new SQL required. Earlier applicable migrations
(including RC571a) remain required. Do not deploy an older migration again
unless it is missing.

WHAT'S NEW
- Each existing home category opens a two-column mobile-friendly overview
  with recorded counts, attention flags, refresh, existing action buttons,
  and relevant indicators. Attendance now has an overview before its records.
- The dashboards cover communications, meeting/work attendance, personnel
  and training, inventory, field operations, apparatus/maintenance,
  documents/reporting/finance, and checks/deficiencies.
- Officer's Dashboard remains the combined command view. Field Operations
  shows existing incident YTD aggregates, no-response, unknown outcomes,
  fire/EMS totals, and dispatch-to-scene P90 for observed service responses.
- Admin reporting includes a grant/budget aggregate CSV, using available
  existing command metrics. It is not a complete grant application or a
  financial statement. No individual or incident-level details are exported.
- Active apparatus workspaces can generate a reusable PNG QR code and copy a
  link. Use the phone's native camera to open the link. The account must sign
  in, belong to the target department and have access to the module; a
  different active department requires explicit confirmation to switch.
  Retired apparatus are not routable. These codes do not submit attendance.
- Apparatus Admin > Customize checklist now offers selectable starter
  templates for general apparatus, engines, tankers, rescue, EMS, and
  wildland apparatus. Review/edit for local procedures; existing/archived
  matching labels are skipped. No new automatic inspections or status updates.
- The existing top Home control refreshes the dashboard so stale category
  metrics are not presented as freshly loaded after edits.

DATA AND LIMITATIONS
Existing module flags, role permissions, RLS, and underlying RPCs remain
in place. Counts are recorded or visible records only, not guarantees of real
world readiness; incomplete sources show an unavailable status instead of
substituting zeros. Additional supply room/PAR, fuel expense, full lifecycle
budget planning, make-up training, and NERIS workflows are separate changes.

TESTING
JavaScript module syntax and release hash verified. Mocked navigation and
section data, P90/no-response, aggregate export, source failure, checklist
duplicate avoidance and authorized/unauthorized QR routing passed.
A browser binary was unavailable in this workspace; no live browser,
Supabase or iPhone end-to-end test was performed. After deployment, check
each enabled section, officer vs member visibility, generate a QR code and
scan from a phone, verify template selections on a test apparatus, and
confirm the grant export contains only expected aggregate rows.
