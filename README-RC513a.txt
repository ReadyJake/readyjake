ReadyJake Beta I RC5.1.3a — Officer’s Dashboard

Prerequisite: RC511 managed profiles, RC505 readiness feed, RC512 reminders.
RC512a phone push integration is independent; this release does not modify it.

1. No new SQL is needed if RC513.sql was already installed. If upgrading from RC512, back up Supabase and run the unchanged RC513.sql in its own SQL Editor query. This creates
   a read-only security-definer summary RPC with explicit department and role
   authorization. If SQL produces an error, stop and send the error.
2. Upload app-rc513a-6eec0e87a1c6.js FIRST, then app.js and index.html together.
   The RC513a JS files are byte-identical. Keep config.js, older versioned JS,
   service worker, manifest, worker/listener, and all existing database jobs.
3. Open the department dashboard as an admin or delegated officer. Select
   Officer’s Dashboard. Select Refresh for a new recorded-data snapshot.
4. Test clicks through into each existing management destination.

Data and permissions:
- Active personnel (including registered and managed profiles), when Personnel
  is enabled and the viewer has relevant officer permissions.
- Apparatus recorded status and RC505 restrictions; not live dispatch status.
- Inspection/follow-up, maintenance, equipment, qualification and attendance
  counts are hidden unless their module and officer permission allow access.
- YTD non-cancelled department incidents, and verified hosted/manual department
  training hours. UTC reporting year, recorded hours (not deduplicated across
  distinct records). Disabled modules excluded.
- Up to eight upcoming department-wide events; restricted calendar entries
  and external/district events are not exposed.
- No patient records, contact details or other individual sensitive data in
  the command summary.
- The panel is a read-only snapshot with a timestamp and refresh. Existing
  destination screens retain their original authorization and save behavior.

TEST:
Sign in as department admin, delegated Training Officer, and ordinary member.
Confirm ordinary members have no Command button and cannot invoke the RPC.
Confirm delegated officer cannot see unauthorized management metrics, switching
departments does not disclose previous data, and disabled modules vanish.
Compare counts with existing management screens and use each shortcut.
Check RC512 reminders, RC512a existing push job if installed, and station board.

Local JS syntax, mocked roles/counts/restriction rendering/shortcut test, and
release matching passed. Live database RPC, browser layout and phone tests
remain required. No automatic dispatch or readiness change occurs.
