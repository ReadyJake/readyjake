READYJAKE — Beta II Pilot RC5.3.1
Direct member training and activity entry

Requires RC530 and existing core training/calendar/attendance RPCs.
1. Back up Supabase and run RC531.sql. Three readiness checks should be true.
   Stop and capture any migration error.
2. Deploy index.html, app.js, app-rc531-2bed497958bd.js, about.html, how-to.html, station-test.html.
   Preserve config.js, push-config.js, sw.js, manifest and prior versioned assets.
   Do not publish SQL or README files.
3. Refresh, confirm RC5.3.1, open Personnel & Training → Personnel → member.
   Training & activities supports completed general training, work sessions,
   meetings, and adding the member to an existing completed event.
4. History shows verified/pending general training and recorded activities
   (subject to permissions and enabled modules). A verified training record
   offers Record / edit evolutions scoped to the selected member.
5. Unscheduled work/meeting creation and attendance are atomic. Reuse the same
   session for other attendees; exact same title/start/type/duration is
   recognized. Existing event entry never intentionally overwrites attendance.
   Work sessions count in existing department work-session attendance statistics.
   No new attendance or training total algorithms. Self-training verification
   follows existing rules; no new blanket self-approval. Existing beta evolution
   self-review is retained. Restricted calendar events are not shown in another
   member's history. Non-training calendar activity uses existing event permission.

Local JavaScript syntax, member-specific allocation logic, source/payload and
release integrity checks. Live Supabase execution and device testing outstanding.
