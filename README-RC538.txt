ReadyJake RC5.3.8 — release compatibility hotfix
RC537 had an outdated internal JavaScript release marker (535). RC538
matches HTML and JS at 538 and retains all RC537 participation changes.
No new SQL. If RC537.sql was already installed, do not rerun it.
If RC537.sql has not been installed, install it before using participation features.
Deploy these files together:
index.html
app.js
app-rc538-02d0041b9728.js
about.html
how-to.html
station-test.html
Preserve config.js, push-config.js, service worker, manifest, images and old versioned scripts.
Reload the app after deployment. Confirm version RC5.3.8.
The generated script's hash, HTML reference, header release marker and
both matching/mismatching startup paths were locally tested.
