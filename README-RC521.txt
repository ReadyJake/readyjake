ReadyJake Beta I — RC5.2.1 (RC521)
Department data exports / portable records

INSTALL
1. Back up the existing deployment and Supabase database. Run RC521.sql in
   Supabase SQL Editor after RC520. RC521 only adds restricted export functions
   and records successful export retrieval in the audit log.
2. Deploy index.html, app.js, app-rc521-*.js, about.html and included artwork
   together. Keep config.js, push-config.js, manifest.json, service worker,
   Cloudflare workers and other deployment files. Do not publish SQL/README.
   Retain older versioned scripts during rollout.
3. Refresh the app and station display. Verify RC5.2.1.

USE
Dept. Admin > Department setup assistant > Department data exports
or Reporting > Department data exports (if enabled).
Select UTC history dates and a dataset to prepare CSV, or prepare a ZIP
of all enabled datasets. Tap the resulting download link. ZIP contains
a manifest with row counts, filters, and date/time of each independent read.
Current snapshots do not filter by history date. 5,000 rows per export,
8 MB JSON per response, 24 MB packet content; oversized requests fail
rather than silently truncating. Split large histories by date.

SCOPE
Only active department admins in verified, nonarchived departments. The
database verifies permissions per retrieval; modules must be enabled.
Roster includes active and revoked memberships, registered and managed.
Manual training and verified hosted department training for department
members only. Certifications are from the current qualifications module.
Incident/attendance, session/attendance, department-wide calendar attendance,
equipment (including electronics), stock, apparatus, inspections, maintenance
orders and completed scheduled services are supported. Current snapshots
include status and retained records; attendance exports are date-filtered.
Excludes contacts, qualification credential numbers, notes/narratives,
private messages, supporting documents, restricted calendar events, patient
care records, authentication data, station secrets and other departments'
records. Review titles and ordinary fields before sharing.
CSV spreadsheet formula-like strings are escaped. This is an administrative
export, NOT a complete database backup, a live snapshot transaction, a restore
format, an automatic external backup or a clinical-data export. Keep regular
database backups separately. The feature is included at no extra charge.

BETA PILOT CHECKLIST
- In SQL Editor, run migration and confirm no errors.
- Sign in with Worcester admin. Export each enabled dataset (including zero-row
  cases) and compare against visible records; verify dates and row counts.
- Export ZIP and open with Excel or a ZIP reader. Check manifest.
- Create/authorize a second test department admin; confirm only its department
  records are returned, and member/no-session access is denied. Verify RLS
  and permission behavior directly using actual authenticated test accounts.
- Revoke a test admin and confirm exports are refused. Verify audit log entries.
- Confirm existing scanner, station QR, alerts and notifications still work.
- Use fictional clinical details only (no live patient-care reporting during beta).
- Keep existing dispatch and incident procedures available; ReadyJake is beta.
- JavaScript and ZIP/CSV logic tested locally; live SQL and phone downloads have
  not been exercised. Complete the pilot checks before wider rollout.
