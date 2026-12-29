ReadyJake RC5.5.2 — Availability & Readiness Forecast
Install over RC551. Run RC552.sql in Supabase SQL Editor. Confirm
"RC552 availability and readiness forecast installed". Deploy index.html,
app.js and the app-rc552-*.js file in this ZIP. Keep existing configuration,
workers, branding and all other files. Do not publish SQL or README.

Home > My availability: six one-tap statuses, default four hours (select
1/2/4/8/12/24 hours before setting), and Clear current status.
Live staffing & forecast: department roster and exact effective coverage
intervals for next 24 hours, 3 days or 7 days; auto-refresh every 15 seconds.
Officer's Dashboard also links to live staffing and forecast.
Plan my availability: choose status, start and end within 30 days; up to seven
days per window, no overlaps, remove incorrect or changed windows.

Available, Responding from home and Responding from work count as declared
initial-response availability. Delayed, standby/backup, unavailable and unknown
are separate. Manual status takes precedence for its selected duration; after
expiry/clear a currently applicable plan is used, else Unknown. No report or
expired report is never treated as unavailable or available.
Forecasts change at exact time boundaries. No inferred staffing, address, GPS,
travel ETA, qualification, incident attendance or automatic dispatch.

Active members see operational status and planned windows for their own verified
department only. Only a member can set or remove their own availability.
Server checks membership, validates windows and protects tables from direct
client access. No contact information or other department data exposed.
Times are displayed/entered in device local time; stored as timestamps.
No push notification or dispatch behavior changes; not a substitute for paging
or actual response confirmation.

Local JS syntax, HTML/release matching and forecast calculation fixture checks
passed. Live database and browser/phone operation not verified. Test with two
registered members, an inactive member and another department before relying
on it. No operational safety or coverage promise.
