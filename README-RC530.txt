READYJAKE — Beta II Pilot RC5.3.0
Training evolutions / activities

Allocate verified general training time to individual activities.
For example, two hours verified → 60 minutes EMS lift assist + 60 minutes
Equipment winter preparation. This does not add more attendance hours.

DEPLOY
1. Back up the database. RC529c must already be installed. Run RC530.sql in
   Supabase; both readiness values should be true. Stop on errors.
2. Publish index.html, app.js, app-rc530-db15aa8fc541.js, how-to.html, about.html,
   and station-test.html. Preserve config.js, push-config.js, sw.js, manifest,
   and previously deployed versioned assets. Do not publish SQL or README.
3. Refresh and confirm RC5.3.0.
4. Personnel & Training → Training records → Record training evolutions.
   Select year and verified training session. An existing calendar training
   can also be opened via Calendar → Event Admin → Record / edit training
   evolutions. For newly backloaded training, verify attendance first.
5. Add activities with category, duration, instructor, skills, optional
   apparatus/equipment and participants. Save. Partial allocations are allowed;
   an individual cannot exceed verified minutes. Existing beta self-review
   permission is preserved; other self-edits require independent review.
6. Training evolution history shows annual categorized totals and CSV export.
   This is a distinct breakdown; annual requirement matching and total general
   training credit remain unchanged. If attendance is reduced below allocated
   minutes, the breakdown is flagged and excluded until corrected.

Manual records are grouped by exact title/provider/date; all rows remain
individually selectable, including duplicate names. Only verified records
are available. No automatic migration of historical activity descriptions.

LOCAL VALIDATION
JavaScript syntax, release consistency, simulated two-evolution allocation,
different participant selections, excess-time rejection, and archive integrity.
Live Supabase migration and deployment testing not performed.
