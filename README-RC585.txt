ReadyJake RC585 — Cabinet Inventory & Shared Apparatus Inspections
Baseline: RC584 Department Readiness & Action Center.

INSTALL: Run RC585.sql in the Supabase SQL Editor before deploying this ZIP.
The migration is transactional and adds protected tables and RPCs. Keep all
previous migrations. Deploy index.html, app.js, the matching app-rc585-*.js,
and sw.js together, preserving other existing files and config.

CABINET INVENTORY (QR OPTIONAL)
Equipment & Inventory > Perform Inventory Checks > Select apparatus >
Select cabinet / recorded location (or All apparatus equipment).
The cabinet list is derived from the existing exact apparatus/compartment
location fields, ignoring capitalization and leading/trailing spaces.
Unassigned locations are grouped explicitly. Each cabinet view retains the
existing recorded presence, condition, notes, discrepancy, repair request
and checker/time workflow; Save & next unchecked stays within the cabinet.
Optional printable QR links open the same cabinet after membership validation.
If a location name changes, regenerate its cabinet label. No QR is needed.
Cabinet selection works even without the new shared inspection SQL.

SHARED INSPECTIONS
Apparatus or Inspections > choose truck > Shared team inspection.
Equipment officers set up named cabinets/checklist sections and assign existing
checklist items. Unassigned checklist items go to General inspection. An officer
starts one inspection per apparatus; authorized active department members
select or scan a section, claim it, enter results and submit to the officer.
Claims use server-side locking and revision checks. A member can release a
claim; an equipment officer can reset a claim or reopen a submitted section
with a reason. Submitted results and cancelled/completed inspection history
are retained. Unsaved answers stay on the current device until submission.
The officer can finalize only after every section is submitted. Finalization
calls the existing rj_submit_apparatus_inspection RPC in the same transaction,
creating one historical inspection and retaining the existing result handling.
If the underlying checklist changes, the officer must cancel/restart rather
than finalize using a mismatched checklist. Individual inspection remains
available (with a warning if a shared inspection is currently open).

A cabinet's equipment checks use the existing inventory records. They are
separate observations, not automatic pass results or automatic team-section
submission. A shared section can link to matching cabinet inventory by name.
The module does not automatically authorize apparatus for service.

Validation: Node syntax, hashed asset matching, ZIP integrity; simulated
cabinet grouping, scoped item lists/progress, optional QR routing, shared
section claim and submission, and final-review availability. SQL could not
be run against the actual Supabase schema in this environment. After applying,
test two separate active member accounts on different sections, stale claims,
officer reset, failed item notes, final sign-off, and the existing inspection
history/readiness view before operational reliance. Test the iPhone QR label
if using QR; tap selection is always available.
