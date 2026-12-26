ReadyJake RC5.4.6 — First arrival to final clear
Install after RC545. Back up Supabase, run RC546.sql, then deploy
index.html, app.js, app-rc546-0ab370cbfcbb.js, about.html, how-to.html,
station-test.html. Keep configuration, service worker, hosting files,
images and earlier scripts. Do not publish SQL/README.

On-scene reporting uses first department resource on scene to confirmed
last department resource clear. Early apparatus/personnel departures never
become the service-level clear. Recognizes department-level returning
and explicit all-units clear; if later scoped response, arrival, or
departure contradicts that clear, no final clear is inferred. An officer
can enter the correct final clear in Actual times. Back in quarters remains
separate. Apparatus matching uses the department's saved unit number/name;
ambiguous untagged combined-service events are not guessed. If a log does
not establish all-clear, the metric is unknown, not last known individual
departure. Original dispatch records, officer-set metrics, verified
attendance records and RC545 multi-callsign functionality are preserved.

Analytics, service rows, CSV, timing editor and incident view use the
same first-arrival/final-clear endpoints. Overview also shows average
incident-wide span (unique incidents, across both services if combined)
when unfiltered, excluding incomplete/unknown intervals. Service-specific
metrics remain separate. Existing imported calls refresh automatically
when viewed or when loading the reporting year. SQL includes self-tests.
Example: E1 arrives 10:05, clears 10:25; personnel remain until 11:00.
On-scene = 55 minutes; back in quarters at 11:12 is not included.
Live Supabase execution not tested; the SQL assertions run on deployment.
