ReadyJake RC578 — Cross-trained Staffing Targets
Baseline: RC577 Staffing Target Save Fix; existing RC576 member development is retained.

INSTALL ORDER
1. Run RC578.sql in the Supabase SQL Editor (required).
2. Deploy index.html, app.js, the matching app-rc578-*.js and sw.js together.
   Keep existing other assets, prior migrations and config.js.

Targets now describe minimum distinct responders and independent minimum qualified
people by capability. A cross-trained responder counts once in the headcount and once
toward each valid capability they hold. For example, seven members can collectively
meet 4 driver, 2 pump, 4 interior, 3 EMS and 2 rescue minimums (15 qualifications).
Each individual capability minimum must be between zero and the headcount target.
Existing numbers are retained but now mean qualification minimums—not separate
simultaneous crew positions. Review existing targets under that meaning.

Readiness Intelligence shows each actual/required count, any unmet minimums and a
24-hour watch based on the lowest individual requirement attainment. This is a
capability availability estimate, never an assignment or operational clearance.
The same person cannot be inferred to perform multiple simultaneous tasks.
Existing access controls and the RC553 save RPC are unchanged.

Validation: JS syntax, package integrity, mock all-five-target saves and a
seven-person/15-qualification example, duplicate-ID defense, and shortfall
detection tested. SQL is based on RC553's original table definition; it has not
been executed against the live Supabase project. Test saving and refreshing
the actual targets after running the migration.
