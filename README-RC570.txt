ReadyJake RC570 — Unified meeting and work session attendance

INSTALL
No additional SQL is required if RC537 and RC569 are already installed.
Deploy index.html, app.js, and the included app-rc570-*.js together.
sw.js is unchanged; retain all other existing site files. Refresh the app.

FIX
Attendance previously listed only rj_sessions and rj_session_attendance.
The personal history also reads rj_calendar_events and rj_calendar_attendance.
Attendance now reads both existing ledgers, showing non-cancelled attendance-
enabled Calendar work sessions and department meetings alongside attendance-
only sessions, newest first. Each uses the original event ID, ledger, and
individual participation duration. No events or attendance rows are copied,
created or deleted by the new view. Existing explicit duplicate reconciliation
remains available to authorized officers; titles alone are not used to merge.

Calendar events use existing Calendar event permissions and row-level access.
Legacy attendance permissions remain unchanged. Event managers can edit
individual participation times and back-enter attendees for department-wide
Calendar work sessions / meetings. Restricted Calendar events keep their
existing management restrictions and can be opened in Calendar by event admins.
Existing cancellation and QR functionality uses the appropriate ledger.
If either data source fails, its error is displayed rather than saying that
no events or attendance exist. Prior RC569b features are retained.

VALIDATION
JS syntax, archive integrity, release alignment, and mocked data/UI tests
passed: calendar and legacy events displayed together, actual time, permission
boundaries, cancelled/non-attendance/unrelated events excluded, newest-first
order, and partial load failures. Production Supabase/iPhone verification
is still required.
