ReadyJake Beta I RC5.1.1 — Department-managed members
DEPLOYMENT:
1. Back up Supabase, including schema. Run RC511.sql once in SQL Editor. The
   migration is transactional; if it reports an error (including an auth.users
   compatibility check), stop and report the exact error. Do not deploy the UI.
2. Upload app-rc511-c6c93224400e.js FIRST. Then replace app.js (identical bytes)
   and index.html together. Keep your current config.js, service worker,
   manifest, email listener/worker/parser, database data, and earlier versioned
   JS assets. No changes to QR scheduling or apparatus alerting.
3. Sign in as a department administrator. Personnel > Add department member
   or Department Admin > Members & permissions > Add department member.
   First and last name required, rank/radio ID/join date/contact optional.
4. Managed profiles appear in the existing roster, and use the same personnel
   IDs as attendance, training, qualifications, equipment and reporting
   screens. Contact information is optional and only exposed to department
   administrators. No auth account is created. Managed accounts cannot be
   assigned a login-admin role or delegated login permissions. Revoking a
   membership retains operational history.

LIVE SMOKE TEST (prefer a test department, before entering real records):
- Confirm an existing registered member still signs in and appears in roster.
- Add a managed test member without phone or email; verify roster label and
  account-type filter. Edit name, rank and radio identifier.
- Verify the member appears in officer attendance selections for past training,
  meetings/work sessions, calendar events and incidents. Record attendance using
  normal officer controls. Confirm quick look and annual report include it.
- Submit a qualification and issue equipment using normal officer controls.
  Check saved records, re-open and verify.
- Confirm a non-admin cannot add/edit a managed member or see optional contact.
  Confirm a member in another department cannot see the record.
- Remove/revoke the test member and confirm historical records are retained.
- Check normal QR check-in, training automation and station alerts still work.

LIMITS:
The live database has not been executed against; the provided FK inspection was
used to design the migration. Compatibility inspection checks explicit
auth.users references in selected core RPCs, but does not prove every existing
RPC, policy or report includes login-free members. Local JS syntax and a mocked
creation/filter test passed. Browser UI and live end-to-end verification remain.
Account linking/merging into a newly registered account is NOT implemented in
this candidate; do not create a duplicate membership or manually alter IDs.
The current communications acknowledgement rules are unchanged; managed
members cannot read or acknowledge app notices. Exclude them from targeted
app-only messages as needed until recipient handling is updated.
Same-name active/pending duplicate prevention is conservative; contact the
developer if two distinct department members share the same name.
