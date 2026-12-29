ReadyJake RC560 — Station Connection Footer
Deploy index.html, app.js and the included cache-busted app-rc560-*.js, then reload the station display.
No new SQL. Previously deployed RC559 remains required for the station availability panel.
The connection status, station label and update timestamp now appear at the bottom of the station display. The operational panels move upward; vertical padding is slightly tighter. The footer stays in document flow, at the bottom of the viewport when space allows and below the content when more space is needed. Disconnected/unavailable status remains conspicuous in red. No station feed, roster, attendance QR or alert logic is changed.
JavaScript syntax and footer DOM-order checks passed locally; actual station TV layout not tested.
