READYJAKE — Beta II Pilot RC5.2.9c
Apparatus qualification self-authorization

The RC529b screen already allowed the authorized beta account to edit its own
apparatus qualifications but required free-text evidence before saving.
RC529c makes notes optional for that account, adds an explicit self-authorization
confirmation, and preserves the existing server-side account/department/officer
permission checks and audit log. Other members still cannot authorize their own
records. No changes to training hours or certification-review requirements.
Only record an actual qualification already earned; this app does not grant
training credentials.

DEPLOY
1. Back up Supabase. Run RC529c.sql (combined installer replacing RC529b;
   requires existing core RC528x schema). The verification query should
   show all three true values.
2. Deploy index.html, app.js, app-rc529c-73107336fb02.js, about.html, how-to.html,
   station-test.html. Preserve config.js, push-config.js, sw.js, manifest,
   and existing deployed versioned scripts. Do not publish SQL/README files.
3. Refresh ReadyJake and confirm RC5.2.9c.
4. Your member record > Apparatus qualifications > Record/Edit qualification:
   select Qualified and scope; leave notes/date blank if appropriate;
   Save qualification; confirm self-authorization. Refresh and verify the
   persisted qualification. Confirm a non-exempt member cannot edit their own.
   
LOCAL VALIDATION
See the release delivery notes. Live Supabase and device testing not performed.
