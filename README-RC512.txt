ReadyJake Beta I RC5.1.2 — Automatic reminders (in-app)
Prerequisite: deployed RC511 database and UI. RC501 event QR cron stays intact.

1. Back up Supabase; run RC512.sql in its own SQL Editor query. The transaction
   checks all candidate data by calling the scheduler once; if a table/column
   dependency causes an error, the migration rolls back. Stop and send the
   exact error before uploading frontend.
2. Upload app-rc512-d0c269f1e744.js first, then app.js and index.html together.
   Keep older versioned JS files, config.js, manifest, service worker, workers,
   and parser files. No change to incident imports, QR or apparatus alerts.
3. Department Admin > Modules & settings > Automatic reminders. Defaults ON.
   Save customized comma-separated intervals; leave a category blank to
   disable it. Set 0 for due/overdue (date categories).
4. The blue unread count at the message bell includes scheduled reminders.
   Open the bell > Automatic reminders. Mark individual/all as read. Read
   reminders remain in the current-reminders section while relevant.
   Cron runs every five minutes, with no officer app session necessary.
   Reminders are displayed in-app; device push, SMS and email are not included.

Defaults: training 24 and 1 hours; meetings/work/general department events
24 and 1 hours; qualifications 90/60/30/7 days + due/overdue; equipment
replacement and checks 90/60/30 days + due/overdue; apparatus inspections 7
days + due/overdue; weekly maintenance and verification summaries.
Weekly grouping, date deadlines, and deduplication keys use UTC. Event times
display locally. Only current department-wide scheduled events are included;
restricted and invited/external training are not broadcast. The system selects
the closest applicable enabled milestone; it does not backfill all earlier
missed milestones. Notice keys prevent duplicates across scheduler runs, and
resolved/changed/cancelled sources leave the current reminder feed. This is
not an archival notification history, nor an emergency paging channel.

TEST:
- Verify cron.job shows readyjake-reminders-512 active and every five minutes,
  with successful cron.job_run_details.
- In a test department schedule training within 24 hours, another within one
  hour; confirm each appears in the blue bell after a tick. Read then wait for
  the next tick; it should not become unread again at the same milestone.
- Cancel or reschedule; old reminder should disappear. Verify disabled category
  suppresses notices. Confirm a restricted event is not broadcast.
- Create a qualification and equipment deadline and pending review; confirm
  correct owner/officer sees notices, unrelated member and other department do not.
- Confirm RC511 managed members' qualifications/equipment can be surfaced to
  authorized officers. No app login or push destination is created for them.
- Existing announcements, critical counts, QR and station display must still work.

Limitations: Live Supabase SQL and browser end-to-end tests unavailable.
JS syntax, interval validation, milestone logic simulation and release file
matching checked locally. Existing push-delivery queue schema was unavailable,
so RC512 intentionally does not enqueue OS push messages.
