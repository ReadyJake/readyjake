ReadyJake RC557 — Visible Member Availability
Deploy index.html, app.js and the included cache-busted app-rc557-*.js.
Requires previously installed RC552, RC553 and RC554 SQL migrations; no new SQL required.
The main dashboard shows the Availability button, staffing counts and a visible named roster grouped by current effective status: available, responding from home, responding from work, delayed response, on call/standby, unavailable and unknown. This is the same department-scoped roster already visible to active members on the Availability page. Planned status is labeled; current status takes precedence, and expired reports do not count as active.
The roster and counts update with the existing 15-second foreground refresh. Unavailable or stale data is cleared and clearly labeled rather than showing an old roster as live. No dispatch, mutual-aid activation or incident response confirmation is automated.
Validation: JavaScript module syntax, group ordering and membership, planned/current precedence, unknown after expiry, ZIP integrity passed locally. Live device/Supabase integration not tested.
