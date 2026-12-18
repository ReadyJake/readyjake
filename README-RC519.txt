ReadyJake Beta I — RC5.1.9 (RC519)
Optional department branding add-on

INSTALL
1. Back up the current Supabase database and deployment. Apply RC519.sql once
   in the Supabase SQL Editor. This is an additive migration; RC518 is required.
2. Deploy index.html, app.js, the new app-rc519-*.js, about.html and included
   artwork/icons at the same app paths in a single deployment.
   Keep existing config.js, push-config.js, manifest.json, service workers,
   Cloudflare workers and other existing project files. Do not deploy SQL/README
   publicly. Do not delete older versioned scripts during rollout.
3. Hard-refresh the app and station display. Header should show RC5.1.9.

USE
Founder Dashboard > Department branding add-on > Enable branding for the
appropriate verified department. This is entitlement management, not billing.
Dept. Admin > Department setup assistant > Department branding.
Choose a PNG, JPEG or WebP logo, optional motto and accent. Save and publish.
Save unpublished draft removes public branding but keeps the settings. Disabling
the add-on also unpublishes the branding; enabling it again requires republishing.
Station display checks branding independently about once per minute.
Existing ReadyJake logo, home-screen icons, alert colors, and modules remain intact.

TEST BEFORE BROAD ROLLOUT
- Founder enables branding for a beta department only.
- Admin uploads a logo and publishes; member checks dashboard and station screen.
- Other departments retain their own appearance; users cannot authorize their own
  entitlement. Verify with a nonadmin and with a different department admin.
- Disable add-on and verify after dashboard reload and station refresh.
- Confirm QR and amber/red alerts are unaffected.
- No automated billing, store integration, report branding or theme-wide overrides.
- JS syntax, static integration and zip integrity checked locally; Supabase migration
  and authenticated browser/device behavior must be verified in beta.
