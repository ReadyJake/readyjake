ReadyJake RC577 — Staffing Target Save Fix
Baseline: RC576 Member Development (including existing RC576 SQL prerequisites).

Deploy index.html, app.js, the matching app-rc577-*.js, and sw.js together.
Keep all other site assets, config.js and existing migrations.
No new SQL migration is required. Uses the existing RC553 target function.

Readiness Intelligence > Configure department staffing targets:
- Each of the five target types has independently captured values and save state.
- Existing zero specialty slots display as 0.
- Each save/clear reports success or the specific validation/database error in its own block.
- Only the affected block is locked while saving; other drafts remain intact.
- The editor stays open, and read-only readiness results refresh without rebuilding it.
- General target changes also request refreshed availability/staffing indicators.
- Existing administrator-only permissions and distinct-person validation are retained.

Testing: JS syntax and mock RPC test of all five individual saves, invalid specialty total,
database error feedback and clearing one target without altering other drafts passed.
Not tested against live Supabase or a real iPhone. The reported original failure could
not be reproduced locally; if a database error remains, its message now appears
directly in the affected block.

After deployment, open Readiness Intelligence, configure and save a valid General
staffing target, then Structure fire, EMS first response, Brush fire and Motor vehicle /
rescue. Check each inline confirmation and the refreshed results.
