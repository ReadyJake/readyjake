ReadyJake RC5.4.9 — Calendar RSVP push and notification readiness
Requires RC548 already installed. Run RC549.sql in Supabase SQL Editor.
Confirm "RC549 calendar push and notification readiness installed".
Deploy index.html, app.js, app-rc549-*.js (the exact file in this ZIP).
Keep existing configuration, service worker, push worker, images and other files.
Do not publish SQL or README.

New future calendar events continue to use the existing Events push category.
The calendar trigger now waits until the event's invitation audience is saved.
The existing queue deduplicates device/category/event; creator excluded, invited
active members only. No push is sent for existing meetings on install.
Registered devices with Events enabled receive generic calendar notifications
via the existing scheduled push Worker, assuming it is configured and running.
RSVP yes/no/maybe is in the Calendar; no private event details in phone push.

A persistent setup/attention banner appears when the current browser/device
cannot receive calendar pushes or cannot be checked. Members retain app access.
Default notification categories remain checked for first-time setup.
Phone OS permission is not overridden; iPhone users must install ReadyJake
on the Home Screen and enable via a direct tap. No live device delivery guarantee.

Personnel > Notification readiness (department admins and event officers)
lists active members: no active registration, event preference off, registered
with delivery issue, registered with no known delivery issue. Counts only,
no device endpoints, keys or private payloads. Server registrations may become
stale; a push service accepting a notification is not proof a person saw it.

Local JavaScript syntax and packaging checks performed; live Supabase and
end-to-end phone delivery not verified. Existing push worker unchanged.
