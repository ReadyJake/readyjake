ReadyJake RC559 — Compact Station Response Availability

1. Install RC559.sql in Supabase SQL Editor. Requires RC552 availability and RC553 readiness targets. The migration adds a single separate, private-station-token-scoped read RPC; no existing station functions are replaced.
2. Deploy index.html, app.js and the included cache-busted app-rc559-*.js. Keep other app files, configuration, station links, service worker and integrations intact.
3. Reload each station browser (the existing #station= private links still work).
4. Verify the response panel below the QR/alert area and announcement, with the five counts and named status groups. The existing QR, alerts, announcement, events and apparatus layout remain intact.
5. Status refreshes with normal 10-second station polls while connected. It is fetched separately so a change in availability does not rebuild QR codes or the rest of the station screen. If the availability feed fails or becomes stale, the names and counts are cleared and status indicates unavailable; offline or revoked station links clear the entire station display. Critical/low/good indicators use the configured general staffing target. No actual response confirmation or mutual-aid activation is implied.
6. Privacy: a registered station link is a private bearer credential. RC559 adds current active member display names and current declared availability to that display, but no contact information, user IDs, future schedules or expiry details. Revoke any link that has been shared publicly. Large roster groups scroll inside the compact panel; no names are silently discarded.

Validation: JavaScript module syntax and mocked station rendering, separation of availability polling from board rebuild, and package integrity checked locally. SQL execution and live station display were not verified in Supabase or on a station TV.
