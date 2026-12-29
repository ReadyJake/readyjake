ReadyJake RC554 — Compact Readiness Button
Prerequisite: RC552 availability and RC553 readiness intelligence migrations.

1. Run RC554.sql in the existing Supabase SQL Editor.
2. Deploy index.html, app.js and the included cache-busted app-rc554-*.js
   to the existing website. Keep all unrelated resources and integrations.
3. Reload ReadyJake. The large dashboard readiness section is replaced by
   one button. Tap it to change personal availability, see live counts,
   view the forecast and (for officers) open Readiness intelligence.
4. Set the general staffing target in Readiness intelligence as a department
   administrator. The home button uses confirmed initial responders only:
   GREEN: at or above target.
   YELLOW: below target but at least half.
   RED: fewer than half of target or zero confirmed.
   GRAY: target unconfigured or staffing data unavailable/stale.
   Red pulses slowly; reduced-motion users see steady red. No color signals
   operational clearance or certification/crew sufficiency.
5. The live count refreshes every 15 seconds when foregrounded. A stalled
   update turns gray after about 30–35 seconds. No dispatch or notification
   behavior is changed.
6. Verify department scoping for regular members, target changes, unknown
   availability, offline behavior and reduced motion in your deployment.
   Existing officer-only intelligence permissions are unchanged.
Validation: JavaScript module syntax and threshold tests passed locally.
Live Supabase/phone integration not verified.
