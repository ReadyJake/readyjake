READYJAKE — Beta II Pilot RC5.3.7
One department activity, individual actual participation duration

Prerequisites: RC536 installed. Back up Supabase.
1. Run RC537.sql in Supabase SQL Editor; expected result: RC537 installed.
2. Deploy index.html, app.js, app-rc537-ae3a7036538e.js,
   about.html, how-to.html, station-test.html. Keep existing configuration,
   push files, service worker, manifest, branding and earlier deployed scripts.
   Do not publish SQL or README files.
3. Refresh ReadyJake and confirm RC5.3.7.

New workflow
- Calendar: schedule one work session or department meeting. Main Calendar
  starts with department-wide attendance enabled when that type is preselected.
- Attendance: Back-enter attendees allows actual hours/minutes individually.
  Existing attendees have Edit participation time. QR/check-ins without an
  explicit duration use the scheduled event duration as the default.
- Personnel > Training & activities: Add to existing event and enter actual time
  for this member, or use Edit participation time on a recorded history entry.
  When manually creating an activity, an existing legacy event with matching
  title and start time is reused even if attendance duration differs. Nearby
  same-type department events within 12 hours block accidental new records;
  schedule a genuinely separate event through Calendar.
- Quick Look and CSV: work/meeting event attendance counts remain separate from
  each member's actual work/meeting participation hours.

Worcester correction
- Go to Attendance > Merge duplicate work sessions / meetings.
- Select the canonical session to KEEP, then select one duplicate to merge.
- Review both timestamps, titles, durations and attendee counts and confirm.
- For the original event with three records, merge two duplicates into the
  same canonical event. Then merge the extra tire-chain session into its
  canonical event. Reopen the panel after each successful merge.
- This credits each distinct participant once. If a participant is on both
  records, keep the longer credit, not the sum. Edit actual time afterwards
  if needed. The duplicate is marked cancelled (no notifications are sent),
  original rows are retained for audit, and the retained event stays on the
  calendar. Merge requires permission for both ledgers, same category, starts
  less than 24 hours apart, completed events outside the QR window, and active
  membership for copied attendees. If a merge fails, the transaction rolls back.
- Restricted calendar events are not included in the merge tool.

Checks: with 5 active records for 2 actual sessions, after 3 merges the
denominator should be 2. A member attending both should show 2/2, and their
individual minutes should match their history, including late work. Confirm a
member who attended only one shows 1/2; confirm no duplicate attendance and
no change in the scheduled length of the retained event. Test deleting an
individual attendance entry with an overridden duration, and verify training
and incident data are unchanged. No automatic data merge occurs on install.
JS syntax and mocked individual/bulk time controls passed. A local merge
model demonstrated five records becoming two with time preserved. Live
PostgreSQL/Supabase execution and on-device tests remain outstanding.
