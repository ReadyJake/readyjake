ReadyJake RC5.4.8 — Fire QR and apparatus crew attendance
Run RC548.sql in Supabase (cumulative RC545–RC548, requires RC544 baseline).
Confirm 'RC548 apparatus QR attendance installed'. Deploy index.html, app.js,
app-rc548-5ab2d5e3ce27.js, about.html, how-to.html, station-test.html.
Keep existing hosting, configuration, worker, images and older scripts.
Do not publish SQL or README.

Fire/combined incident QR / self-submission: select any active apparatus
from department inventory, Station / standby, or Direct to scene.
The existing token checks and officer review remain. EMS-only form unchanged.
Apparatus crew inherit unit arrival-to-clear after approval; station time
is not incorrectly classified as on scene, and direct-to-scene retains
personal radio times. Unknown unit clear is not guessed. Manage attendance
shows unit responding, arrival, clear, and back-in-quarters. Officers can
correct a unit once, updating its verified crew, and assign apparatus to
already verified Scene members. Manual individual clear exceptions remain.
Existing incident-level all-clear and reporting remain separate.
Retired apparatus excluded from selection but historical labels retained.

Local syntax and fixture checks; SQL includes native regression assertions.
Live Supabase execution not verified. QR validity period is unchanged.
