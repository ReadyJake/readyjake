ReadyJake RC583 — Compact Weather & Fire Danger
Baseline RC582 Compact Response Availability. No new SQL required.
Keep all prior database migrations. Deploy index.html, app.js, matching
app-rc583-*.js and sw.js together, preserving existing config and other assets.

Weather now opens with the same compact section menu used in Response
Availability and Staffing Analytics. One section is shown at a time.
Back or the main Weather button returns to the menu.

Menu:
- Current observations
- NWS weather alerts
- Hourly forecast
- Seven-day forecast
- Radar & official links
- Fire danger map (when configured)
- Local weather stations (when configured)
- Weather notifications
- Department weather settings (admins only)
- Refresh weather (direct action)

The existing dashboard NWS alert banner remains visible and color-coded and
opens the alert section directly. Weather notifications also open that section.
Forecasts and observations retain the existing weather sources and refresh
intervals; polling does not return the user to the menu or wipe settings drafts
when the configuration is unchanged. Official links and advisory text remain
available. Station displays, availability, staffing and permissions are unchanged.

Validation: JS syntax, ZIP integrity and simulated section navigation, live
updates, alert routing, settings draft retention, manual refresh, configured
map and admin/disabled module visibility. Browser runtime unavailable; live
iPhone display and production feeds not tested.
