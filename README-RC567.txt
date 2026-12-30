ReadyJake RC567 — Inventory service and apparatus navigation

1. Run RC567.sql in Supabase SQL Editor. It updates the department-scoped read-only inventory RPC with apparatus roster labels and linked unit keys. No new base-table access or write grants. Active rostered units are included even with zero linked assets; unresolved links do not reveal identifiers from another department. Existing RC565/566 permission correction is retained.
2. Deploy index.html, app.js and the included cache-busted app-rc567-*.js together. sw.js is unchanged and included for existing notifications; keep other site files in place.

Dashboard > Equipment & inventory > Equipment inventory now opens section buttons: All inventory, Fire Department, EMS / Rescue Squad, Shared equipment, Unclassified. Choose a section to see Individual Assets, Apparatus Equipment and Stock & Consumables; authorized equipment managers also see Capital Replacement Forecast.

Individual Assets includes all individually tracked records in the selected service section, with type tabs, apparatus dropdown, text search and one-button-per-asset detail. Apparatus Equipment opens the department's actual roster (including units with no linked equipment); click a unit to see only the selected service section's equipment linked to that apparatus. All inventory shows the unit's full linked inventory. The apparatus view is not a separate inventory and records are not duplicated. Existing member/stock assignment and editing controls are preserved for authorized equipment managers, while general members only see the restricted read-only projection. New equipment is entered under Individual Assets; apparatus assignment uses existing linking workflow.

Validation: JS module syntax, simulated service/area/apparatus navigation, actual-link filtering, zero-item apparatus, combined filters, read-only field scope, and release/hash consistency. Live Supabase and iPhone visual validation remain outstanding.
