ReadyJake RC5.3.9 — convert department-managed member to registered account
=========================================================================
Install on top of RC538. RC511 (managed members) and RC537 (participation)
must already be installed. BACK UP the Supabase database before installation.
Run RC539.sql once in the Supabase SQL editor; deploy only after it succeeds.

Deploy these release files together:
  index.html
  app.js
  app-rc539-2a5c98613da3.js
  about.html
  how-to.html
  station-test.html
Keep your existing config.js, push-config.js, service worker, manifest, images,
older versioned application scripts and other hosting files. Never replace
configuration or authentication settings with generic defaults. Reload RC5.3.9.

Converting an existing department-managed member
------------------------------------------------
1. In Dept. Admin > roster, select the original managed member. Under
   Department-managed profile, verify and save the correct email.
2. Open Convert to registered member. Copy the registration link and give
   it to the member. They must create their own account with that same
   email, confirm it, sign in and request membership in the department.
   If the login account already exists, use that account (Forgot password?
   if needed). A contact email is not a login or password.
3. Return to the managed member and select Find confirmed account. Verify
   the registered name and email with the actual member. Check the identity
   confirmation box and click Link account & preserve records.
4. The account becomes active. The original roster-only membership is
   retired. Its historical identity and original contact metadata are
   archived, and the operational member references follow the registered
   account. Review their member profile, rank/radio, training, attendance,
   equipment, apparatus qualifications and original join date.
5. The member should reload or sign in again to see the department.

Do not separately approve the duplicate pending account when the email
matches a managed member. RC539 redirects matching pending approvals to the
conversion path. Do not delete the managed record before converting.

Safety: administrator only, active verified department, exact confirmed
email match, pending or active ordinary account in the same department,
explicit identity confirmation. No password can be set by an administrator.
Existing rank/radio conflicts, officer permissions, duplicate unique
records or unresolved database references stop the conversion atomically.
No silent merging of conflicting attendance or qualifications. The old
profile is preserved for historical audit purposes; its roster membership
is removed and cannot be restored as a separate member. The original
contact details can be viewed under Prior department-managed record.

Validation: local JavaScript syntax and version/hash checks; mocked browser
conversion interaction tested for missing match, explicit confirmation,
conflict, success and department switch. SQL transaction, permissions and
schema references were reviewed statically; no live Supabase execution or
end-to-end authentication test was available. Test first with a disposable
managed member with training, attendance, equipment and qualifications,
then a confirmed test account. Verify counts and records before using it
with production members. Stop if SQL installation or conversion reports an
error; no manual deleting records or bypassing the identity check.

Supabase authentication email delivery and confirmation templates are
server settings and are not changed by this release. If an account still
cannot sign in after email confirmation and password reset, verify it
exists in Supabase Authentication > Users before attempting conversion.
