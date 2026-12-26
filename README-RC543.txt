ReadyJake RC5.4.3 — automatic personnel radio timeline
======================================================
Install on top of RC542. Back up Supabase. Run RC543.sql in the SQL
editor and wait for success before deploying the new app.

Deploy together:
  index.html
  app.js
  app-rc543-2975674ae0ff.js
  about.html
  how-to.html
  station-test.html
Keep config.js, push-config.js, service worker, manifest, images,
older versioned application scripts, dispatch parser and hosting files.
Do not publish SQL or README files. Reload RC5.4.3.

Workflow
--------
Field Operations > View incidents & attendance > View incident.
The Personnel radio timeline now shows each recognized responder with
their automatically recorded responding/sign-on, on-scene and individual
clear timestamps where those events exist.

Example (illustrative, not the actual Worcester incident):
03:55 WORM: P14 and P11 responding
03:58 WORM: P14 and P11 on scene
Both personnel receive responding 03:55 and on-scene 03:58.

Select Actual times / all clear. Dispatch, first responding, first on
scene and per-person times are already populated. Enter one collective
clear/returning time and, separately if known, available/back-in-quarters.
Save actual times. It updates the service response metrics and calculates
minutes for verified Scene responders with consistent arrival/departure
times. Missing or contradictory individual times are not overwritten.
Advanced correction fields are collapsed by default; use them for
exceptions only. Individual clear times can precede the collective clear.

Verified attendance is never automatically created or approved by the
timeline parser. Existing pending review remains; an affirmative scene
event can queue a pending submission. When an officer approves a Scene
submission with previously unknown minutes, the app may calculate them
from an unambiguous radio arrival plus personal or service-wide clear.
Explicitly supplied pending minutes are preserved. A personal F1 C/R does
not establish an all-clear for the whole department.

Database changes
----------------
- Persistent, department-scoped radio event snapshot per call/service/member.
- Import trigger and re-scan on opening an incident; scan cache is invalidated
  when the report or active roster radio assignments change.
- Recent imported calls (up to 500 within one year) are backfilled when the
  migration runs. Older incidents scan when opened.
- Supports grouped IDs separated by spaces, commas, slashes or "and".
  Callsigns are normalized, including aliases F1 and K5, and exact boundaries
  avoid P1 matching P14. Mixed statuses, requests and negation are skipped
  by the new timestamp parser; agency tags isolate Fire and EMS.
- Service analytics use the earliest dispatch-derived responding/arrival
  time without overwriting existing officer-corrected metric rows.
- Original narrative and attendance approval history remain intact.
- Officer all-clear saves use the existing audited RC542 timing API.
- Personally recorded clear is not promoted to department-wide clear.

Verify after installing
-----------------------
1. Open the Lift Assist without reimporting. Check both P14 and P11 appear
   in Personnel radio timeline with matching timestamps when the log lists
   both on one event line.
2. Check F1 and K5 still resolve to the rescue squad director.
3. Enter actual all-clear once and see verified responders' minutes preview.
   Save and verify the old 73-minute entry is corrected if a valid arrival
   exists. Verify existing officer-corrected and unrelated attendance stays
   unchanged when excluded or incomplete.
4. Check analytics first responding, first on scene, clear and available.
   Test a combined Fire/EMS call separately.
5. Check pending attendance remains pending until reviewed.

Local validation: JavaScript syntax and mocked simplified editor/save,
including both P14/P11 with the same arrival, one all-clear, pending
exclusion, individual C/R and expected previous minutes. SQL migration
contains self-tests for grouped ID recognition, P1 vs P14, F-1 vs F1 and
mixed/negative status handling. Live PostgreSQL and the actual dispatch
report have not been executed/tested here. Unsupported log formats require
review; send the exact timestamped lines if they are not recognized.
