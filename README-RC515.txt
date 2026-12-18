ReadyJake Beta I RC5.1.5 — Automated Department Reporting

INSTALL
1. Back up your database and deployed website. Run RC515.sql after RC514 and RC514a
   in Supabase SQL Editor. This uses existing pg_cron, reports, response metrics,
   attendance, administration and apparatus tables.
2. Upload app-rc515-54a9848338bc.js first, then app.js and index.html together.
   Keep current config.js, push-config.js, manifest, service worker, prior versioned
   assets and Cloudflare workers. Icons and logo are unchanged.
3. Department Admin > enable Reporting if not already enabled.
   Dashboard > Documents & reports > Reporting; or Officer's Dashboard > Department reports.
4. Load a closed month or year, refresh if attendance changed, review, and approve.
   Approved reports remain frozen; reopening and approval actions are audited.
   Export selected internal summaries and member CSV or Print / Save PDF.
   Community summary is available only on approved reports. Nothing is automatically public.
   Detailed annual reports remain available under the existing reports tab.

AUTOMATION
Daily 12:15 UTC (7:15 AM Eastern standard / 8:15 AM daylight): creates the previous
month's draft if missing. During January also creates last year's annual draft.
Existing drafts and approved reports are never overwritten by the scheduler.
No automatic pushes or emails. Claims of delivery are not made.
Manual generation supports past or current periods. Approval requires a completed UTC period.
Reports use UTC to match existing administrative reports; credentials and apparatus
readiness are current at generation, not a historical reconstruction.
Mutual aid is a text match on incident type; no aid-given/received direction is inferred.
Training person-hours and recorded incident attendance hours are separate, not total labor.
No clinical or incident narrative records, no private calendar events, no patient data.
Historical membership participation percentages are not eligibility-adjusted.
No historical apparatus out-of-service duration, because status-history durations are
not established in the current schema; current status and maintenance counts are included.

VERIFY IN SUPABASE
select public.rj515_auto_reports() as drafts_created;
select jobid, jobname, schedule, active from cron.job where jobname='readyjake-reporting-515';
select department_id, period, period_start, generated_at, approved_at
from public.rj515_reports order by period_start desc limit 20;
Run the auto function twice; the second run should create zero drafts if records are unchanged.
Review SQL warnings if generation failed. Test with a department admin, and verify that a
regular member cannot use rj515_report or read rj515_reports directly.
Test PDF and CSV on your iPhone; browser print UI varies. Validate draft counts against
known incidents and records before approving. SQL not executed against your live Supabase
database during packaging. RC516/517 remain paused.
