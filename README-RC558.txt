ReadyJake RC558 — Response Availability navigation
Deploy index.html, app.js and the included cache-busted app-rc558-*.js.
Requires previously installed RC552, RC553 and RC554 SQL migrations; no new SQL migration is required.
Response Availability is now a red-outlined primary menu button, with the live green/yellow/red/gray staffing indicator preserved. The old standalone home button is removed; the home staffing counts and named roster remain visible. The new button follows the current department and refreshes while the app is foregrounded, including on other menu pages.
The Response Availability page puts all six personal-status buttons first, then department staffing and live member availability. Forecast, plans, and the officer-only Readiness Intelligence entry follow below. Explanatory content is moved into a disclosure.
If live availability does not load, the page shows a concise error and the database error code where available. The browser console retains the error for diagnosis. Run the included optional RC558-CheckAvailability.sql read-only check if you suspect the RC552–RC554 migrations were not installed. No live database access was available to identify the error shown in the screenshots.
Local JS module syntax, static nav uniqueness and page-order checks passed; actual iPhone / Supabase integration not tested.
