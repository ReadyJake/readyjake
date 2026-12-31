READYJAKE RC573 — COMPACT RECORD BROWSERS

BASE: RC572 Section Dashboards. Deploy index.html, app.js, and the matching
app-rc573-*.js together. Keep all existing site assets/configuration.
sw.js is unchanged and included. No new SQL required; prior migrations remain
required (including RC571a if not yet applied).

ATTENDANCE RECORDS
- A compact list of 10 meetings/work sessions per page replaces the previous
  stack of expanded event cards. Both Calendar and legacy attendance-only
  records remain included and cancelled events remain excluded.
- Search title, date, location, description; filter by year, month, and type.
  The default is all records, newest first.
- Each list record shows date, type, scheduled duration, and the signed-in
  member's personal attendance status. A failed lookup is shown as unavailable.
- Selecting a record opens a dedicated detail view. Officer attendee lists,
  participation-time edits, back-entry, QR, station publishing and cancellation
  remain in that detail view under the original module/RLS permission rules.
  Restricted calendar event rules are unchanged.
- Back returns to the previous results page and retains filters; edits reopen
  the selected record. A new entry from the department menu opens the list.
- Attendee/roster reads are deferred until a record is opened. The list loads
  at most two member-scoped attendance requests for the 10 visible records.
  Both event sources use stable, paginated database reads.

INCIDENT RECORDS
- The same compact 10-record list and separate detail view are used by
  View incidents & attendance. Existing year and service filters remain.
- Search incident/run number, type, date and participation status.
- All original incident, QR, attendance, correction, dispatch, edit and
  cancellation/delete-duplicate actions remain in the selected detail view.
- Year records use stable paginated reads in place of the prior 1,000-record
  truncation; returning to the list restores the prior results page.
- Fire/EMS/combined accents are retained.

VALIDATION
JavaScript syntax, release hash and ZIP integrity verified. Mocked tests
passed for 24 attendance records across two ledgers, 26 incident records,
10-per-page navigation, search, personal attendance statuses, lazy detail
reads, member/officer controls, record refresh, and back-navigation.
No live Supabase or iPhone/browser end-to-end test was performed. Check
attendance records and incidents after deployment, including opening and
editing a past event and returning to the filtered page.
