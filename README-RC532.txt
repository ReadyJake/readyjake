READYJAKE — Beta II Pilot RC5.3.2
Training officer access and unified member activity entry

INSTALL
1. Back up Supabase. Run RC532.sql once. It includes the RC530 and RC531
   migrations (requires RC529c and core schema), in one transaction.
   A successful result says RC532 installed. If any error appears, stop and
   provide the complete error; do not deploy the new app yet.
2. Deploy index.html, app.js, app-rc532-5b6cd1732b91.js, about.html, how-to.html,
   and station-test.html. Keep config.js, push-config.js, sw.js, manifest,
   logos and previous versioned assets. Do not publish SQL/README files.
3. Sign out and back in and confirm RC5.3.2.

WHAT TO TEST
- The account previously authorized by RC514a has self-training review in
  active, verified departments in which it holds training authority.
  Worcester Fire & Rescue's matching active membership is promoted to
  department administrator if needed. Other departments are not promoted.
  Enabled modules and separate clinical privileges still apply.
- Training records: verify a pending own training submission. Verify or correct
  own hosted training from the event and select own name in bulk attendance.
- Personnel > select member > Training & activities > Record activity. Choose
  Training, Work session or Meeting; enter title, date/time and duration.
  Optionally expand Add other attendees, then select multiple members.
  Save once. Entries are transactional; duplicate training warns rather than
  creating a new record. Other members retain current verification rules.
- From member history, verified or pending manual training can be converted to
  a work session or meeting. The old source is retained as non-creditable,
  with a reclassification note. A hosted event conversion affects ALL
  recorded attendees and QR arrivals, not just the selected member.
  Original event is retained as cancelled/non-creditable. If individual
  durations differ, participants are not active in the hosting department,
  conversion stops without changes. Planned events with no attendance can also
  be converted; prior RSVPs stay on the original event.
- Confirm reports show the correct hours/attendance after conversion and
  that regular officer accounts still cannot authorize their own training.
- Clinical record restrictions and other departments' privileges are unchanged.

Local JavaScript syntax and package integrity checked. The live Supabase
schema and operational records are not accessible in this workspace.
The SQL has a schema preflight but has not been executed against production.
Test on a non-critical record after installation.
