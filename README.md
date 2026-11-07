# Golf Speed Plan (PWA)

Installable, offline-capable golf speed and skill plan: daily check-ins, guided mobility timer, drills, speed log, Testing Days.

Live: https://soulztek.github.io/golf-plan/

- `npm install && npm run build` → `dist/` (Vite + React; `scripts/gen-sw.mjs` writes the service worker).
- Deploys to GitHub Pages via `.github/workflows/pages.yml` on push to `main`.
- Data is stored in the browser (localStorage) on each device; use Log → Backup to export/import.


## Simple Workout tab

The Workout tab opens with a repeatable **15-minute mobility + 40-minute strength** session.
Stretching is logged before the workout unlocks. The budgets include equipment changes and rests;
finish the prescribed sets and rest instead of adding volume to fill the time. The timer guides the
session but never checks off exercises automatically. Saved checkmarks survive a reload; the timer
does not survive a reload. Switching tabs retains a running timer until it is stopped or the stage ends.

- **Mobility (15):** easy walk/march 2, 90/90 switches 3, active hamstring raises 3,
  open books 3, ankle rocks 2, light band pull-aparts 2 minutes.
- **Strength (40):** setup/practice sets 5, trap bar 2×6 in 8, dumbbell bench 2×8 in 8,
  supported row 2×8/side in 7, supported split squat 2×6/side in 6,
  standing Pallof press 2×8/side in 6 minutes.
- Use the same routine **instead of** Strength A/B on Tuesday and Thursday, not in addition.
  Keep Thursday lighter before Friday golf. Round, rest, speed and testing days keep their existing plan.
- The original sessions, minimum versions and demos remain under **Other training + original plan**.
- Completion uses the existing daily `mobility`/`strength` credits, with versioned IDs in `days.drills`.
  There are no database/schema changes, new storage keys or duplicate daily XP categories.

Verification: `npm test`, `npm run build`; workout-specific tests: `npm run test:workout`.
Manual checks before release: small-phone layout, keyboard checkboxes/details, stage ordering,
exercise check-off → stage completion, timer during tab changes, reload persistence, dark mode,
and a signed-in two-device sync when the backend is ready.


## Personal lists

Open **More → Lists** to create/rename lists, add/edit tasks and check/uncheck them.
Enter submits a new task; completed tasks fold away. Deleting a list or task requires
confirmation. There are no timed reminders, notification permissions, recurring tasks,
third-party account connections, XP or streak effects.

List data lives in the existing golf store (`lists`), so local save and JSON backup/import
include it. Old stores normalize to empty lists without changing their training records.
Signed-in sync uses the existing private `user_data` golf store; no database tables or
policies change. As before, signing out leaves the on-device data in place—this is not
an account-isolated local vault and should be used on your own device.

Each list/task has a stable ID; text/name and completion have separate timestamped
registers. Merging preserves independent edits; newer updates to the same field win
(with deterministic tie-breaking). Tombstones are retained indefinitely, and deletion
wins even over later offline edits. Deleted lists keep children hidden, including tasks
added by a stale device. Recreating a deleted item requires a new ID.

Same-account clean pulls reconcile list registers too, and the final sync apply retains
list edits made while a request was pending. This helps repair whole-store upload races
on the next successful sync; it is eventual reconciliation, not server-side transactions
or a guarantee across devices running old app versions. Concurrent edits of the same
field do not retain revision history, and clocks on unseen devices can affect which
value wins. Backups remain recommended.

Verification: `npm run test:lists` tests reducers, JSON persistence, merge conflicts and
server-rendered UI. Before release, manually check narrow-phone layout, keyboard focus,
Enter-to-add, edit/cancel, confirmed deletion, completed-task reopening, dark mode,
account transitions and two signed-in devices (including offline edits and reconnects).
