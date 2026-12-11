ReadyJake Beta I RC4.5 — Registration and approval notifications
Prerequisite: RC4.4 and prior migrations installed, working RC4 push Worker.
1. Run migration.sql once in Supabase SQL Editor. Transactional; no retroactive push alerts.
2. Replace index.html, app.js and sw.js in the main ReadyJake repository. Do not replace push-config.js, configuration, or Cloudflare Worker files.
3. Reopen installed app. My ReadyJake > Phone notifications. Check new registration, membership and department application options (as permitted); save. Already enabled devices of the requesting founder have these options enabled by the migration. Other administrators must opt in.
4. Test with a new account, a membership request, and a department application; confirm appropriate devices receive generic alerts and pending counters clear after decisions. Signup alerts include accounts awaiting email confirmation. Dept. Admin count is for selected department; Founder and My ReadyJake count pending department applications, not total registered accounts. Existing pending requests count immediately.
5. Worker runs every minute; delivery is not guaranteed or instantaneous. Existing notification settings and delivery keys are retained. No new Cloudflare configuration or Worker deployment required.
Validation: JS syntax and ZIP integrity checked. Supabase execution and live device testing not performed here.
