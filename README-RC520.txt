ReadyJake Beta I — RC5.2.0 (RC520)
Beta II readiness: stability and diagnostics

INSTALL
1. Back up Supabase and your current deployment. Apply RC519 if not already
   installed, then RC520.sql in Supabase SQL Editor. RC520 creates a read-only
   founder health RPC; it does not change scheduled jobs, notification settings,
   records, self-verification permissions, module entitlements or pricing.
2. Deploy index.html, app.js, app-rc520-*.js, about.html and included artwork
   together. Keep existing config.js, push-config.js, manifest.json, service
   workers, Cloudflare workers and other project files. Do not publish SQL/README.
   Preserve older versioned scripts during rollout.
3. Refresh the app and station display. Header should show RC5.2.0.

CHANGES
- Switching departments reloads the app to isolate prior page requests and
  remembers the selected department per account in the current browser tab.
- Signed-out sessions clear visible private app UI and reload.
- Active, verified, nonarchived department memberships are rechecked periodically
  while viewing the app; a detected access change reloads the session.
- Ordinary startup no longer loads full founder controls or admin roster,
  rank and certification setup. Open Founder Dashboard or Dept. Admin as needed.
- Button/form duplicate-action guard while a wrapped action remains in flight.
  This is not a database idempotency guarantee.
- Station feed/branding requests time out after 15 seconds; an offline event
  hides station operational information until a successful refresh.
- Founder Dashboard > Beta system health displays installed components, three
  known cron jobs and aggregate push-queue counts (not phone delivery receipts).
- ReadyJake and station icons, branding and existing alert behavior unchanged.

BETA CHECKLIST (perform before wider rollout)
- Verify member, officer, admin and founder login and sign-out on actual devices.
- Change departments on mobile and desktop; verify correct roster and access.
- Revoke an active test membership and confirm access reload; separately test
  direct authenticated RPC/table permissions in Supabase (UI checks are not RLS).
- Check password recovery and attendance QR scans during real beta testing.
- Try a double-click on a wrapped save action; check that duplicate rows were
  not introduced. Test bulk imports separately.
- Disconnect and reconnect station display network; stale display should hide,
  then reappear after new successful feed. Confirm alert and QR readability.
- Check all three cron jobs in founder health; compare timestamps with Supabase.
- Test a real phone notification; queue finalization is not proof of delivery.
- Confirm prior department branding and paid add-on gating.
- Confirm no release mismatch across iOS PWA, Android browser and station display.

VALIDATION
JavaScript parses. Mocked unit checks pass for department scope, archived
department rejection, repeat action guard and request timeout. UI wiring and
ZIP integrity checked. The local Chromium executable was unavailable for an
end-to-end browser run. Live Supabase SQL execution and device testing are
still outstanding. This is a beta candidate, not an audited security release.
