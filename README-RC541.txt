ReadyJake RC5.4.1 — multiple radio callsigns per member
======================================================
Install on top of RC540 (RC539 SQL already applied). Back up Supabase.
1. Run RC541.sql in the Supabase SQL editor. Wait for success.
2. Deploy index.html, app.js, app-rc541-89c6c8b70858.js, about.html,
   how-to.html and station-test.html together. Keep existing config.js,
   push-config.js, service worker, manifest, images, older versioned
   scripts, dispatch parser, and hosting files. Do not publish SQL/README.
3. Reload RC5.4.1.

Worcester example
-----------------
Dept. Admin > Membership approvals / roster > rescue squad director:
Primary radio callsign: K5
Additional radio callsigns: F1
Select Save radio callsigns.

Field Operations > Incidents & Attendance > open the missed EMS incident.
The dispatch log shows identified personnel with the matched callsigns.
Select Review dispatch personnel matches / rescan attendance.
If a qualifying scene, station or standby entry is present, the existing
review workflow queues one pending attendance submission for this member.
Sign-on, requested response, en route, and similar mentions can identify
the member but do not establish attendance on their own. Existing approved,
pending or denied records are not overwritten. The original dispatch text
is never edited. Approval remains an officer action.

Database changes
----------------
Adds a department-membership radio_aliases array (up to 20 additional IDs).
Existing primary identifiers are kept. Separators/case are normalized for
matching; F1, F-1, F 1 and lowercase variants match, but F1 does not match
F10. Duplicate active assignments are rejected within a department.
Pre-existing ambiguous callsigns are not used for automatic attendance.
The same callsign can belong to different departments. Managed-member
conversion now preserves aliases along with the radio identifier.

Validation checklist after installation
---------------------------------------
- Existing K5 still resolves; F1 resolves to the same member.
- Both identifiers in one dispatch report yield one candidate and at most
  one pending attendance record even after rescanning.
- F10 is not interpreted as F1. F-1 and F 1 match F1.
- Unknown/ambiguous IDs do not automatically record attendance.
- Try assigning F1 to another active member of the same department:
  saving must fail without changing the member.
- Check an existing approved/denied attendance record remains unchanged.
- Verify another department's members never appear in Worcester's matches.
- Use a test incident for any test data; do not modify original dispatch logs.

Local validation: JavaScript syntax, release asset/hash integrity and
rendering checks. The PostgreSQL migration and end-to-end dispatch behavior
have not been executed against the live Supabase project.
