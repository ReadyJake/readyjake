ReadyJake RC5.5.1 — My ReadyJake directory and required member contact profile
Install over RC549 or RC550. Run RC551.sql in Supabase SQL Editor before deploying
index.html, app.js and app-rc551-*.js from this ZIP. Keep configuration, service
worker, notification Worker and other assets. Do not publish SQL or README.

My ReadyJake always opens to a directory when tapped. Account & administration,
My profile, My training, Phone notifications, Department access and Register a
department have separate buttons. Training loads only when selected.
Existing onboarding and operational warnings remain visible when applicable.

My profile requires name, address, city/state/postal code, contact email,
one valid phone number, and a primary emergency contact with relationship and
phone. Secondary contact optional; entered secondary must be complete.
Contact email does not change the account sign-in email. Name changes update
the existing profile; no membership or historical identities are replaced.

New self-service membership requests require a saved contact profile, enforced
by a database trigger and onboarding UI. Existing active responders receive
a persistent required-profile warning but are not locked out of operational
tools. Existing department-managed accounts are not required to create login
profiles. Admins can view a registered active member's private details under
Personnel > member > Private contact & emergency information.
Only the member and active admins in their own verified department have access.
Private table has RLS, no direct client grants; RPC checks explicit membership.
No contact information added to roster exports, notifications or station display.

Local JS syntax, HTML directory structure, and navigation tests passed.
Live browser and Supabase migration/permissions not tested here. After deploy,
test with an ordinary member, a department administrator and a different
department administrator to verify access boundaries. Verify a new member cannot
request membership before saving the contact form. Existing operational access
is intentionally preserved.
