ReadyJake RC568 — Direct apparatus and compartment assignment

INSTALL
1. Run RC568.sql in the Supabase SQL Editor. It includes RC567 read-only inventory
   roster support and adds two nullable columns for truck-specific compartment text
   and its linked unit, plus an assignment consistency trigger. No new write grants.
2. Deploy index.html, app.js, and the included cache-busted app-rc568-*.js together.
   sw.js is unchanged. Keep other existing site files in place.
3. Refresh the app; verify by adding an asset to a truck and moving it to another.

USE
Equipment inventory > Fire Department (or other inventory section) > Apparatus
Equipment > E2 (or any active unit).
- Add new asset: apparatus is preselected; enter the name, category, condition,
  and optional compartment / mounting location, then save.
- Assign existing asset: search and select an existing asset in this service
  section, enter the compartment, then save. Confirm before moving from another
  apparatus. Use All inventory to find assets from any service section.
- Individual Assets > asset > Equipment Admin > Edit equipment: choose a truck,
  edit its compartment, or choose Not assigned to apparatus to return to station
  inventory. Member-issued assets must be returned before assigning to a truck.
- Compartment text appears on asset buttons and details and is searchable for
  authorized managers and operational read-only members. Station/storage location
  remains independent. Previously typed storage locations are not automatically
  reclassified as compartments.
- No duplicated assets and no changes to roles or delegated permissions.

VALIDATION
JS syntax, mock admin/member hierarchy, empty apparatus controls, preselected
truck, eligible asset selection, exact update payload, compartment reset, and
read-only display verified. Production Supabase migration and live iPhone
behavior have not been tested here. Run migration before deploying the app.
