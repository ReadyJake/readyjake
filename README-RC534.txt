READYJAKE — Beta II Pilot RC5.3.4
Member training and activity history — Delete entry for all ledgers

Prerequisite: RC532.sql installed. RC534 includes idempotent RC533 setup.
1. Back up Supabase. Run RC534.sql. Success: RC534 installed.
2. Deploy index.html, app.js, app-rc534-bdd211ca3a72.js, about.html, how-to.html,
   and station-test.html. Preserve config.js, push-config.js, sw.js, manifest,
   logos and earlier versioned assets. Do not publish SQL or README files.
3. Refresh, confirm RC5.3.4, open Personnel > member > Training & activities >
   Training & activity history. Each authorized row now shows Delete entry.

Covered record kinds:
- Manual training (pending, verified, denied): void credit and hide ordinary
  history record, keep underlying evidence and audit snapshot.
- Hosted training: remove selected member's credit only; keep shared event,
  other attendees and independent QR arrival.
- Reclassified manual training: hide original non-creditable source; resulting
  work session remains a separate row and can be deleted separately.
- Work sessions and meetings (session ledger): remove only selected member's
  attendance, retain shared session.
- Calendar or community activities (calendar ledger): remove only that member's
  attendance, retain event.

Backend decides the per-row permission; UI no longer limits deletion to one
kind or status. Officers need their existing corresponding module permission.
The known RC532 account can remove its own records with the appropriate role;
other officers still require independent review for their own entries.
Restricted calendar events, other departments and clinical records remain
protected. Deletions are audited and transactional. If record status/duration
changes, refresh before retrying.

Tests to perform:
- Open a member with all four ledger types, including a reclassified original.
  Confirm that each row permitted for your account has Delete entry.
- Remove work/meeting/calendar test attendance and check other attendees
  remain unchanged; test re-entry.
- Remove a test reclassified source and confirm the separate work session
  entry remains, then delete that entry if desired.
- Repeat as another officer: own deletion must be refused.
- Confirm all credit/attendance reports reflect the correction.

Local JavaScript syntax and release package verification passed. Production
Supabase execution and live permission testing remain outstanding.
