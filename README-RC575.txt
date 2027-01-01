READYJAKE RC575 — EVENT TRAINING CERTIFICATES

BASE: RC574 Weather Intelligence. Run RC575.sql in Supabase SQL Editor.
Prior migrations (including RC574, RC530/532 and RC542) must remain installed.
Deploy index.html, app.js, matching app-rc575-*.js and sw.js together.
Retain all other existing site files/configuration. No third-party PDF library,
additional storage bucket or paid branding add-on is required.

WORKFLOW
- Calendar > completed Training event > Event Admin > Generate / manage
  certificates. Verify attendees and actual participation minutes first.
- Training Records > Record training evolutions > Find completed training
  allows the same certificate workflow for past hosted events.
- Select specific verified attendees or all eligible attendees, enter the
  instructor, confirm issue. An officer from the hosting department must
  authorize issuance. Verified visitors/mutual aid attendees are eligible.
- The database derives member identity, issuer, event title, local training
  date, actual verified minutes and individual topic allocations directly from
  existing records. It does not accept client-supplied certificate text or hours.
- Each certificate receives a unique RJ-prefixed UUID. Issue date is UTC;
  training date uses the department time zone. Names use verified identity
  at record, with profile display name as fallback; rank only if recorded.
- Issued certificates appear in My ReadyJake > My training > My training
  certificates, linked to the source event. Access to personal issued
  certificates does not rely on current membership in the issuing department.
- Download individual PDFs or select up to 50 active certificates for a ZIP
  (existing 25 MB export limit; choose smaller batches if needed).
- Officer can revoke with reason and reissue. A change to attendance credit,
  event identity/date/cancellation or topic allocation automatically revokes
  affected certificates, preserving metadata/reason for audit. Previously
  downloaded PDFs cannot be recalled; this is not a public verification system.
- Existing independent self-review rules are respected server-side.
- Department Admin > Training certificate branding supports image upload.
  Worcester patch is seeded for verified Worcester VT departments. Both
  the patch and later images are retained as immutable versions by certificate.
  No additional app file is needed for the seed; it is embedded in SQL.
- Landscape Letter PDF includes separate topic breakdown page(s) if allocated.
  Browser-rendered PDF pages are 216 DPI raster images (printable but text
  is not selectable). No handwritten/electronic cryptographic signature is
  implied; the authorizing officer name is the recorded issuer.

VALIDATION
- JavaScript syntax, content hash, ZIP integrity, original HTML ID preservation
  and embedded logo byte integrity verified.
- Generated sample PDF with real supplied department artwork and clearly
  marked fictional sample attendee; rendered both certificate and topic page
  and inspected them visually. Tested longer names/titles, multi-page topic
  output, rejection of revoked certificate, and binary PDF ZIP packaging.
- Live Supabase migration and end-to-end issuance on a real account have not
  been tested. Migration is based on established training RPC and schema
  references in RC530/532/533 and RC574. If SQL fails, stop and report the
  exact error before deploying. Browser/device rendering should be verified
  on iPhone and desktop after release.

POST-DEPLOY CHECK
1. Open a completed training event with verified attendees. Issue one test
   certificate to an eligible member. Confirm actual time, logo and officer.
2. Log in as that member and verify only their own certificate is accessible.
3. Download the PDF and bulk ZIP. Verify topic detail pages and certificate ID.
4. Revoke and reissue the test certificate, then correct its attendance and
   verify it becomes revoked automatically. Confirm no duplicate credit.
5. Confirm a different department has no access to the event/certificate.
