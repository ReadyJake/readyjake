ReadyJake Beta I RC4.6 — Communications & Electronics
Requires all migrations through RC4.5. Back up database before running migration.sql once.
Replace index.html and app.js only. Keep config.js, push-config.js and existing sw.js (included unchanged).
Dashboard > Equipment & inventory > Communications & Electronics. Inventory module must be enabled.
Department Admin > Membership approvals > member officer permissions > Communications & Electronics.
Administrators and existing Equipment Officers have access too; electronics-only officers use scoped RPCs.
Existing assets remain in the same inventory. For already-entered equipment, edit its category in general inventory to one of the exact categories shown in the electronics workspace; do not import a duplicate.
Import CSV or pasted TSV, map headers, preview and confirm; max 250 per batch, no overwrite, duplicate check by asset ID or manufacturer+serial. No native XLSX or locked-file bypass. Imported equipment starts unassigned; map old assignment text to Notes if needed, then assign directly. Unmapped fields are not imported.
Service notes are electronics history, not work orders. Existing capital forecasts include the shared assets. No separate calibration workflow or bulk programming update yet. Assignment history captures changes performed from this workspace; old general inventory changes are not retroactively logged here.
JS syntax and ZIP integrity checks only; live database migration, RLS/permission tests, CSV import, and device UI tests remain required.
