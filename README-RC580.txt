ReadyJake RC580 — Edit and Renew Certifications
Baseline RC579 EMS Capability Coverage. RC579a VEFR recognition remains unchanged.

1. Run RC580.sql in Supabase SQL Editor.
2. Deploy index.html, app.js, matching app-rc580-*.js and sw.js together.

Personnel > select member > Certifications > Edit / renew certification.
For the Director's existing verified EMT record:
- Enter the certification/license number.
- Select Expires on a date and enter the expiration.
- Enter a brief verification note (do not put the credential number in the note).
- Check the confirmation of verified details and save.

Documents are OPTIONAL and are not required for certification recognition.
The existing qualification ID, attached evidence, linked roles and other records
are retained. A verified record remains verified only after the authorized officer
explicitly reaffirms verification. Pending/denied records return to normal review.
No automatic verification, no new credentials, and no duplicate records.

The server enforces qualification officer permissions, active membership,
verified/active department and existing independent review rules (including
the existing narrowly configured beta self-review exception). It rejects stale
edits. Department audit log records before/after title, issuer, dates, status,
reviewer, reason and whether credential number or notes changed; full numbers
and private notes are not duplicated in the audit log.

Readiness evaluates a verified EMS credential by recognized title, expiration
and availability; an uploaded document is not required. Unknown/expired dates
continue to be excluded until corrected.

Tests: JS syntax, mock edit of existing verified EMT record with no evidence,
existing ID preserved, inline validation, attestation, stale error feedback,
and pending/denied workflow tested. SQL has not been executed against the live
Supabase project. Verify the edited record displays the correct number, date,
and verification state before relying on readiness output.
