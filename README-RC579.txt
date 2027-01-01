ReadyJake RC579 — EMS Qualification Coverage & Response Capability Menu
Baseline RC578 Cross-Trained Staffing; retain earlier migrations and other site assets.

1. Apply RC579.sql in Supabase SQL Editor.
2. Deploy index.html, app.js, matching app-rc579-*.js and sw.js together.

Personnel > select member > Response capability roles now appears for active
members even if the roster omits the status field; the server still verifies
active membership and qualification-officer access. Explicit inactive members
remain excluded. The role panel opens directly and shows automatically counted EMS
credentials and any separately approved department role.

Readiness now includes current verified EMS-category provider credentials with
a known, unexpired date and a recognized standard title (EMR, EMT, AEMT, paramedic,
and common variants). CPR, first aid, unknown/pending/expired credentials,
course records and unrecognized custom titles do not count automatically.
Custom titles may be handled via separately approved response capability roles.
Personnel module must be enabled. An individual's availability must still qualify
as initial response. Multiple credentials/manual approval count the person once.
No operational permissions or role approvals are created automatically.

Readiness Intelligence > Declared initial-response capabilities > Who is counted
by capability lists the available members behind each count. Existing distinct
headcount and cross-trained capability target semantics are retained.

Testing: JS syntax, simulated available EMT, duplicate and expired capability
handling, missing roster status, inactive/unauthorized menu exclusion, static
SQL title normalization and package integrity. The SQL has not been executed
against live Supabase. Verify the Director has a current verified EMS-category
credential with a known future expiration date, and check the named list after
deployment. A certification alone is not operational clearance or licensure.
