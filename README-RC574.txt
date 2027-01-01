READYJAKE RC574 — WEATHER & FIRE DANGER INTELLIGENCE

BASE: RC573 Compact Record Browsers. Run RC574.sql once in Supabase SQL Editor
before publishing index.html, app.js, matching app-rc574-*.js, and sw.js.
Retain all existing site assets, configuration, backend functions and prior migrations.
No paid weather service is required for the included NWS features.

FEATURES
- Weather button, home weather summary, and persistent color-coded NWS alert
  strip (red for severe/extreme, amber for other active warnings/advisories).
- Full NWS alert text, expiry and official instructions. The alerts cover the
  configured public station/town coordinate, not the entire response district.
- Nearby NWS station temperature, wind, gusts, dew point and humidity. If the
  first station lacks recent data, try up to two other nearby official stations.
  Station data are labeled with the source and observation timestamp.
- Hourly and seven-day point forecasts, radar and official alerts links.
- Official Vermont ANR fire danger map embedded in the weather page, refreshed
  every 15 minutes while displayed. Retrieval time is NOT a publication date.
  Always check the date on the actual map and official status page; ordinary
  forecasting season is March 20–November 30. Outside that period the map is
  explicitly marked potentially historical, never treated as today's rating.
- Weather on the shared station display, validated against the existing station
  token. A compact conditions/alert tile and official map link are included.
- Worcester is preconfigured using public municipal coordinates for weather,
  Vermont ANR map, and KVTWORCE13/KVTWORCE6 external links. Administrators
  can edit location, enable/disable the module, shared-station visibility,
  .gov fire-danger image URL and up to two PWS station links in Weather.
  Other departments are not enabled by default.
- No Weather Underground scraping, API key or implied live PWS readings.
  Live PWS integration requires an authorized feed and appropriate data rights.
- Burn Permits links to Weather when enabled.
- Optional browser/device weather notifications while the app is running.
  They are deduplicated locally per user/department and alert ID. Clicking
  notification opens Weather where possible. Existing dispatch and notification
  workflows stay separate.

LIMITATIONS
- Background push for closed/suspended apps is NOT implemented by this release.
  It requires server-side weather polling and integration with the existing
  Web Push dispatch backend, which is not included in RC573. Official NWS/WEA
  warnings should remain the primary alert channel.
- Public weather endpoints are queried directly from the client; network/CORS,
  provider downtime and browser background throttling affect availability.
  Alert failures show unavailable, not a false all-clear. Refresh polling uses
  a 2-minute request cache; forecasts and observations have separate caches.
- No live Supabase migration, iPhone notification, or deployed NWS endpoint
  test was performed in this environment. Chromium was not installed fully.
  SQL is based on existing RC573 table/column references. If a migration error
  occurs, stop and report the message rather than partially deploying.

VALIDATION
- JS syntax, service worker syntax, HTML element preservation, content hash,
  and ZIP integrity verified.
- Mocked JS tests: coordinates, unit conversions, official URLs, season,
  active/expired/test/cancelled alerts, severity order, stale observation
  fallback, forecast reads, caching, feed failure and offline state.
- After deployment: confirm Worcester weather button, NWS observation, map
  timestamp/season, alert status, individual device notification opt-in and
  station display. Verify a second department cannot read/write Worcester
  settings or access its station display without its valid station token.

Sources:
NWS API: https://www.weather.gov/documentation/services-web-api
Vermont fire danger: https://fpr.vermont.gov/forest/wildland-fire/monitoring-fire-danger
Vermont ANR map: https://anrmaps.vermont.gov/websites/firedanger/VermontFireDanger.jpg
Worcester township location: Vermont Municipalities dataset (2026).
