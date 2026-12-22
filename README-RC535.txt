READYJAKE — Beta II Pilot RC5.3.5
Officer readiness — apparatus qualifications and verified training hours

Prerequisites: RC514, RC529c and prior current release RC534 installed.
1. Back up Supabase. Run RC535.sql. Success: RC535 installed.
2. Deploy index.html, app.js, app-rc535-49187d7a7753.js, about.html, how-to.html,
   and station-test.html. Preserve config.js, push-config.js, sw.js, manifest,
   logos and earlier deployed versioned scripts. Do not publish SQL or README files.
3. Refresh ReadyJake; confirm RC5.3.5 and open Officer's Dashboard > Readiness.

Changes:
- Certifications / credentials retain the original verification and renewal counts.
- Apparatus qualifications display a separate count of distinct non-retired units
  with qualified, expired, due soon, in-training and revoked records as applicable.
  Open Apparatus qualification details to see unit, scope, status and expiry.
  A missing qualification date does not exclude a qualified record.
- Hosted training attendance counts events, not hours. The participation detail
  now separately displays YTD verified total, hosted and manual training hours.
  Manual records do not silently mark a scheduled event as attended. If the FAST
  Squad session was hosted, verify the member against the existing calendar event.
- No record changes, invented hours, permission grants or eligibility changes.
  Retired apparatus are omitted from readiness; history is unchanged.
- Existing administrative readiness tone logic is retained; this is not an
  operational authorization. Existing UTC reporting dates are preserved.

Test in Worcester: verify the two existing certifications remain. Compare the
apparatus count and list with Personnel > member > Apparatus qualifications.
Open Recorded participation and verify the credited FAST Squad hour is shown
in the training-hours breakdown. Verify that a member without qualification
records shows zero, and that users without qualification permission don't see
apparatus qualifications. Verify another department's records remain excluded.
Local JS syntax and mock readiness rendering validated. Live database execution
and device testing have not been performed.
