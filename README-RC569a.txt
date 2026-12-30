ReadyJake RC569a — Visible equipment status during inventory checks

Requires RC569.sql already installed. No additional SQL migration.
Deploy index.html, app.js, and the included app-rc569a-*.js together; sw.js
is unchanged. Keep other site files in place. Refresh the app.

Open Equipment inventory > Perform Inventory Checks > apparatus > asset.
Equipment status is visible immediately and can be selected either before or
after confirming Present. Select Serviceable, Needs repair, Out of service, or
Unknown. Presence and observed status must both be confirmed before saving a
present asset. Location change remains available immediately.
For Not present, status/location stay visible but disabled; the missing check
does not overwrite the previously recorded condition or location.
Equipment administrators' changes update the master asset on save. Other active
members' observations are saved and discrepancies flagged as in RC569.
No data, permission, or history changes outside this workflow.

Validation: JS syntax, mock workflow, and release archive consistency checked.
Live deployed application/iPhone testing still required.
