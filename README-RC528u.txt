READYJAKE — Beta II Pilot RC5.2.8u
Department-configurable run numbering

Apply RC528s.sql first if not already installed; then run RC528u.sql.
RC483+ response metrics and RC528c prerequisites must already be present.
Deploy index.html, app.js, app-rc528u-*.js, about.html, how-to.html and
station-test.html; preserve configuration, artwork, manifest, service worker
and prior versioned JS. Do not publish SQL or this README as website files.

Nothing automatically activates for any department upon installation.
Each administrator can choose the department's time zone (IANA), activation
date, annual reset or continuous sequence, format, optional prefix,
starting number and qualifying incident policy. Departments that do not opt
in retain their existing manual numbering behavior. Fire and EMS share
one sequence within each participating department.

WORCESTER CONFIGURATION: Dept. Admin → Setup assistant → Department run
numbering. Set:
  Time zone: America/New_York
  Activation: 2027-01-01 (midnight Eastern)
  Reset: Every January 1
  Format: YYYY-NNNN
  Prefix: blank
  First number: 1
  Assign to: Confirmed response only
Save the policy. No sequence is consumed merely by importing a dispatch
record with no confirmed response. Either Fire or EMS responded status
qualifies (dispatch or officer source). Joint incidents receive one number.
Station standby, undetermined, no response and cancelled do not qualify.
Confirmed responses receive numbers in confirmation/import order, using the
incident's local calendar year. Late confirmations are not retroactively
renumbered. Once issued, a number is permanently reserved, even if later
voided. A correct reconfirmation of the same incident restores its original
number. Admins can inspect the department's numbering register by year.
The first issuance locks the settings, preventing accidental renumbering.
Existing approved PDFs remain unchanged. New approvals snapshot both dispatch
and department run numbers. A separate policy-versioning workflow would
be needed for future changes to an already-active numbering policy.

STAGING VERIFICATION (before production rollout)
1. Install both migrations on staging and use fictional departments; configure
   an activation date with no overlapping incidents. Use today for staging
   and current/past-today test incident timestamps.
2. Create pre-activation incident with manual number; confirm unchanged.
3. Create new Fire, EMS, combined, undetermined, standby, cancelled, and
   no-response examples. Verify only confirmed examples consume numbers.
4. Confirm the same incident twice, then mark it no response and reconfirm;
   ensure no duplicate allocation and correct void/restore register state.
5. Confirm two distinct incidents concurrently; verify unique sequential
   numbers. Confirm another department starts independently.
6. Test date boundaries using test timestamps and a separate test department
   with an earlier activation date; do not manipulate production time.
7. Verify ordinary users and other-department admins cannot change policy,
   browse the register or set the automatic run field manually.
8. Open customer incident report, approve fictional content and verify both
   numbers in PDF; ensure old approved reports are not modified.
9. Verify dispatch import and officer correction still work normally.

Local validation: JavaScript syntax, sample PDF text extraction (both numbers),
timezone boundary and format previews, package consistency. PostgreSQL
migration and concurrency behavior require staging validation; no live
Supabase or mobile test was performed.
