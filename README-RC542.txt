ReadyJake RC5.4.2 — incident timeline and actual scene durations
================================================================
Install on top of RC541. Back up Supabase and apply RC542.sql as a
single transaction in the SQL editor. Only deploy after it succeeds.

Deploy together:
  index.html
  app.js
  app-rc542-eed1e7d37b00.js
  about.html
  how-to.html
  station-test.html
Keep config.js, push-config.js, service worker, manifest, images,
older versioned application scripts, dispatch parser and hosting files.
Do not publish SQL or README files. Reload RC5.4.2.

Workflow
--------
Field Operations > Incidents & Attendance > View incident >
Actual incident times / correct scene minutes.
The same button is available in Manage attendance.

1. Confirm the prefilled first-on-scene time; when no service arrival
   exists, timestamped affirmative personnel radio matches can suggest it.
2. Enter the time ALL personnel/units were clear and returning.
3. Enter the separate time the service was available/back in quarters.
   Leave it blank if unknown. These values save to the existing analytics
   metrics and are marked officer-corrected, with an audit reason.
4. For verified Scene responders, confirm their respective actual arrival
   (suggested from timestamped callsign evidence when possible). Check the
   responders whose existing minutes should change. Leave their individual
   departure blank to apply the service-wide clear time, or enter a known
   earlier departure. Use Select responders with arrival times if useful.
5. Enter the correction reason and save. The transaction saves analytics
   plus the selected verified durations together; unselected, pending,
   denied, station and standby attendance are unchanged. Pending Scene
   responders must first be approved.

The dispatch narrative and original recorded incident window are not
modified. New attendance entries no longer default to the entire incident
window. Actual responder arrival/departure and corrected minutes are
stored; ordinary later attendance corrections clear stale timing metadata.
Incident details now show the effective response timings. Fire and EMS
services are edited separately for combined incidents. The available
timestamp represents service-wide readiness, not individual apparatus logs.

Local date/time inputs use the department numbering time zone, then report
time zone, then Eastern time. The radio parser suggests only affirmative,
timestamped scene matches, including known F1/K5 aliases, and handles
midnight rollover. It does not assume that a personal C/R transmission
was an all-clear. Unsupported or ambiguous log formats need manual times.
Ambiguous/missing daylight-saving local times are rejected; existing
Analytics correction accepts explicit UTC offsets.

Validation after installation
-----------------------------
- Open the missed Lift Assist; confirm first-on-scene and enter actual
  all-clear time. Check actual ready/in-service time only if known.
- Select Chris's verified Scene entry. Confirm his radio arrival, then see
  calculated minutes (not dispatch-to-report-close). Save and verify both
  the record and reporting analytics. This also works for self-correction
  using the existing officer authorization.
- Select two different verified responders with different radio arrival
  times. Confirm a shared clear generates distinct durations and leaving
  a responder unselected preserves their existing minutes.
- Verify Fire available/back-in-quarters is separate from all-clear.
- Check a combined call keeps separate service timelines, the original
  dispatch log remains intact, and blank times remain unknown.
- Test stale record rejection and invalid chronological order.

Local checks: JavaScript syntax, mocked editor/save payload, example K2/F1
radio arrivals, separate service filtering, midnight, negative mentions,
time-zone/DST handling, release asset/hash and archive integrity.
No live Supabase SQL execution or phone testing was performed.
