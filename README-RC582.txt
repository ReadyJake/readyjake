ReadyJake RC582 — Compact Response Availability
Baseline RC581 Compact Staffing Analytics; retains all prior improvements.
No new SQL required. Keep prior database migrations.

Deploy index.html, app.js, matching app-rc582-*.js and sw.js together, preserving
the existing config and other assets.

Response Availability still opens with the same quick status buttons, duration
selector, current status and last-updated time. Everything below the timestamp
is in a two-column menu:
- Department staffing
- Live member availability
- Coverage forecast
- Plan my availability
- My upcoming windows
- Availability reminders
- Readiness Intelligence (direct link, only for authorized members)
- How availability is calculated

Open one section at a time. Back returns to the section menu. Tapping Response
Availability in the main navigation returns to the quick controls and menu.
Planned dates and status remain in their existing mounted form across navigation.
Live counts, forecast, upcoming windows, and status continue using the existing
15-second refresh and stale-data checks. The reminder section opens its existing
settings on demand. No calculations, permissions, or database calls changed.
The dashboard's compact live staffing display is untouched.

Validation: syntax, ZIP integrity, simulated section navigation, live updates
while sections are hidden, plan draft retention and save, reminders and direct
Readiness Intelligence navigation passed. Live iPhone layout is not verified.
