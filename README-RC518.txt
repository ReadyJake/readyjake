ReadyJake Beta I RC5.1.8 — Department Setup & Bulk Imports

INSTALL
1. Back up your deployed app and database. Confirm RC515 reporting SQL (the
   corrected version posted in chat), RC514a and all prior migrations are installed.
2. Run RC518.sql in the Supabase SQL Editor. This does not create or import
   member records until an administrator confirms an import.
3. Upload app-rc518-bc983988f8a2.js first, then replace app.js and index.html together.
   Retain config.js, push-config.js, manifest, service worker, prior versioned JS
   assets, and existing Cloudflare workers. Logo and phone icons unchanged.
4. Department Admin > Department setup assistant > Bulk data imports, or
   Officer's Dashboard > Department setup & imports. The existing live checklist,
   module/rank/permission configuration and invitation tools remain intact.
   Optional admin-only department contact is saved separately. Verified identity
   and district affiliation remain under existing ReadyJake administrative controls.

IMPORT ORDER
- Configure ranks and enabled modules first. Download exact CSV templates.
- Import personnel: name, rank, radio ID, joined date, optional phone/email.
  NEW members are active ordinary department-managed members, not login accounts.
  Existing registered members, historical statuses and officer permissions are
  not overwritten. Adjust status/role individually through existing controls.
- Import certifications and historical training using exact name, radio ID, or
  member UUID (preferred). Reference CSVs available. Certification entries remain
  pending, and training uses the existing officer/self-review rules.
- Import apparatus and individual equipment. Equipment requires asset numbers
  and is unassigned; use the established assignment screen afterwards.
  Apparatus condition/status defaults to Unknown, not readiness certification.
- Import historical incidents and historical meeting/work sessions, then import
  incident attendance and session attendance. Historical incidents/sessions must
  be at least 24 hours old. Times must include UTC offset or Z to avoid ambiguity.
  Imported incidents do not invent dispatch or scene timestamps or response outcomes.
  No patient details, incident narratives or clinical records.
- Preview each batch (maximum 250 rows, 2 MB). Existing identifiers/records
  are skipped, repeated identifiers within a file reject the batch, and validation
  errors must be fixed. Commit revalidates server-side. One failing write rolls
  back the entire batch. Exact existing records are not changed. No data is
  written by preview. For a connection failure check import history before retrying.
- Import history shows successful batch category, time, and counts; audit log
  records the responsible administrator. Raw CSV is not stored in the history.
  Error/duplicate messages appear in preview; database constraints may also
  produce a commit-time error. Imports are administrator-only and respect modules.

VERIFICATION
Test in a verified test department before importing production history.
Confirm a normal member cannot call rj518_import, rj518_references, rj518_history,
or rj518_contact or read their stored tables. Preview a 2-line personnel CSV, commit,
and preview the identical file again: existing records should skip. Preview a file
containing invalid or repeated radio IDs and confirm that commit cannot proceed.
Test training and certification review, apparatus, equipment, historical incidents,
and meeting attendance separately. Check Import history, audit log, and RC515
reports. SQL was not executed against the live database during packaging.
JavaScript syntax, release asset integrity, CSV parser and template tests passed.
RC516/517 remain paused.
