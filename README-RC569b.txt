ReadyJake RC569b — Inventory quick-look repair notes

Requires RC569.sql already installed. No additional SQL migration.
Deploy index.html, app.js, and the included app-rc569b-*.js together;
sw.js is unchanged. Keep other site files in place. Refresh the app.

Latest saved check notes for Needs repair and Out of service now appear directly
beneath the status on the equipment tile, with the check timestamp below.
No old defect note is shown after a serviceable/unknown/missing check or when
the equipment is assigned to a different apparatus. Blank notes stay hidden.
Notes longer than 180 Unicode characters show a preview; tap the item to see
the complete latest note. All previous notes remain available in check history.
No changes to check capture, permissions, or the stored data.

Includes RC569a's always-visible status dropdown. JS syntax, mocked navigation
and note behavior tested, and archive release alignment verified.
Live phone testing remains required.
