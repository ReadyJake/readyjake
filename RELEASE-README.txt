ReadyJake Beta I RC4.6.1 — Station display exit
Replace index.html and app.js only. No new SQL. Requires RC4.6 migration already installed. Keep existing service worker and push configuration.
Exit station display leaves document fullscreen, stops local station polling and attempts to close only its own tab. If blocked, use Ctrl+W or Command+W. Browser F11/kiosk mode may require manual exit. No display registration or other tabs are modified.
JavaScript syntax checked; live station browser behavior not tested.
