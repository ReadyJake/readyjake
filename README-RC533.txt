READYJAKE — Beta II Pilot RC5.3.3
Delete incorrectly entered training

Prerequisite: successfully installed RC532.sql.
1. Back up the database and run RC533.sql in Supabase.
   Success: RC533 installed.
2. Deploy index.html, app.js, app-rc533-566f44ca7b25.js, about.html, how-to.html,
   and station-test.html. Preserve your existing config, service worker,
   manifest, logos and previous versioned assets. Do not publish SQL/README.
3. Refresh and confirm RC5.3.3.

Use Personnel > select member > Training & activities >
Training & activity history > Delete incorrect training.
The reason defaults to Entered in error. Confirm or edit it.
This action is also available for the authorized account's independent
training history, department pending reviews, and individual attendance
in Calendar > Training > Event admin.

A manual record is retained with a non-creditable denied status and a
void correction note; it is hidden from ordinary member training history.
This protects evidence and permits corrected re-entry. Administrative
exports may retain the denied audit record; only verified hours count.
A hosted training removes just that member's verified attendance; the
event, other attendees, RSVP responses and QR arrival remain intact.
An authorized officer may deliberately re-verify the attendance later.
Old evolution allocations are removed and saved with the previous record
in the officer audit log. Apparatus/operator training already has its
separate Void incorrect entry control.

Authorized training officers may remove another member's record.
The existing RC532 account-specific exception applies to self-removal.
Other officers cannot delete their own training. Stale status/minute
changes cause a refresh-and-retry error, rather than deleting a changed
record. All corrections are transactional and audited.

Acceptance tests after deployment:
- Remove a test pending manual record; confirm no review remains.
- Remove a test verified manual record; verify totals decrease and
  corrected re-entry works without a duplicate error.
- Remove one attendee's verified credit from a completed training; confirm
  other members and the scheduled event are unchanged.
- Verify former evolution breakdown no longer contributes hours.
- Verify another regular officer cannot remove their own training.
- Verify unauthorized and cross-department requests fail.

Local JS syntax and release archive checked. Production database migration
and end-to-end verification have not been performed in this workspace.
