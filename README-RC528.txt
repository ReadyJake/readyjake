READYJAKE — Beta II Pilot RC5.2.8
Cumulative upgrade RC523 through RC528, from RC522

INSTALL (one migration and one website deployment)
1. Back up the Supabase database and existing website deployment. Apply the
   previous required migrations through RC522 first. Do not roll back any
   completed RC523 migration: this cumulative migration is safe to rerun
   on the original RC523 schema. Run RC523-528.sql in the Supabase SQL Editor.
2. Deploy index.html, app.js, the new app-rc528-*.js, about.html and included
   artwork together. Keep config.js, push-config.js, manifest, existing service
   worker, Cloudflare workers, and previous versioned scripts. Do not publish
   SQL or this README. No need to deploy individual RC523–RC527 builds.
3. Refresh app and station display and verify RC5.2.8. Phone icons and
   ReadyJake artwork are unchanged.

RC523 — PILOT SETUP
Dept. Admin > Department setup assistant > Beta II pilot checklist.
Invite members with department-specific signup link (selects department only,
no access granted). One registered admin, one ordinary registered member and
one enabled module are required along with five admin-confirmed tests.
My ReadyJake > Founder Dashboard > Beta II department rollout: copy chief
invitation; verify department using existing workflow; review readiness,
start, pause, or return pilot. Status is tracking only, not access control
or independent safety/compliance certification. No automatic invite emails.

RC524 — DISTRICT DIRECTORY
Officer's Dashboard > District directory & mutual aid coordination.
Requires existing Officer Network permission. The server only returns other
verified nonarchived departments in the same configured district; it does
not return private contacts, staffing or operational availability. Search
by department, code, or state. Find authorized officers opens the existing
private officer message composer, filtered to the selected department.
Select recipients and send manually. No changes to membership or messaging
permissions. Not an emergency dispatch or incident command replacement.

RC525 — TRAINING INVITATIONS
Calendar > scheduled training > existing audience/share action. Search,
filter and select verified departments; save individual invitations and/or
share with the verified district. The existing rj_share_training RPC applies
authorization. Invited members see RSVP in their normal calendar; upcoming
training invitations lists visible district/invited events over 90 days
(up to 300 queried). Direct invitations use the existing calendar audience,
not an automatic new phone push or email. No automatic RSVP/enrollment.

RC526 — INDIVIDUAL ACTIVITY EXPORT
Member profile / My ReadyJake > Member quick look. Choose Last year, YTD,
this month, lifetime or custom range; Activity report / download exports
CSV with member, department, date window and authorized participation metrics.
Download verified training details when available. Current credential and
asset counts are not historic attendance metrics and are excluded from CSV.
Percentages not eligibility-adjusted; joint incidents can appear in both
fire and EMS. Department verified/manual training is not total portable
training across all departments. Use existing portable training history
for cross-department credits; do not add overlapping totals. Member report
is a current view of recorded data, not a frozen/certified annual report.

RC527 — EXPIRATION REMINDERS
My member profile and Officer's Dashboard > Certification & equipment
reminders: displays currently visible scheduled credential, equipment and
apparatus inspection milestones. Can mark as read. Admin sees whether the
existing department reminder setting and in-app/phone cron jobs are active.
Configure intervals through existing automatic reminder settings. This
release reuses RC512 and RC512a, does not create duplicate cron jobs or push
jobs, change preferences or alter the push claim/worker. If RC512a was not
installed/active, the phone scheduler is shown as inactive; that earlier
migration is a separate prerequisite for phone delivery, not silently
installed here. Push requires registered opted-in devices and functioning
worker/phone service. Active scheduler does not prove delivery. Verify on
real device with non-sensitive test records before relying on notices.

RC528 — BRANDING ADD-ON
Founder Dashboard > Department branding add-on: search/filter entitlement
list and see counts of enabled/published/not enabled. Enable/disable
manually; disable unpublishes branding. Dept. Admin > setup assistant >
Department branding: dashboard and approximate station preview; explicit
publish confirmation. Existing add-on entitlement, artwork validation and
member/station publication rules remain unchanged. No automated billing.

ROLLOUT TESTS (use test records before expanding)
- Test migration in a backup/test project first. Verify all existing RC522
  functionality plus new checklist, concurrent save revision, founder review,
  invitation signup and ordinary member approval with a separate account.
- Confirm members of differently configured districts cannot query directory
  for an unauthorized department; verify authorized officer messages and
  phone delivery separately. Never use as sole dispatch/command channel.
- Test training audience sharing and cancellation, unrelated department
  visibility, calendar RSVP and capacity; verify local calendars unaffected.
- Compare CSV with known attendance for one member and year, and confirm
  unrelated member/department cannot access unauthorized data via RPC.
- Check reminder status and real test notification, confirm existing cron
  schedules are unchanged and one milestone does not repeat every five minutes.
- Test branding publication/disable with station screen and phone; verify no
  entitlement changes from ordinary or other department accounts.
- Review QR, scanner, station display, exports and clinical privacy regression.
  Keep established emergency procedures; no real patient data during pilot.

VERIFICATION (optional, Supabase SQL Editor)
select jobid,jobname,schedule,active from cron.job
where jobname in ('readyjake-reminders-512','readyjake-reminder-push-512a')
order by jobname;

Locally checked JS syntax, invitation/audience selection and activity metric
logic, release consistency, unchanged image assets, and archive integrity.
Live migration, permissions, end-to-end browser and phone tests not performed.
