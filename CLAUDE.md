# Rules for agents working on this repo

- Personal daily-use workout tracker for one person on iPhone. Keep it simple and fast to use mid-workout.
- Single-file app in `index.html`. No frameworks, no accounts, no external services beyond GitHub Pages.
- Units are lbs. Three settings: Recover / Normal / Push.
- Never lose the user's data: localStorage key `workout-tracker` must survive every update. Migrate old data forward; never reset it. Bump `VERSION` in index.html when behaviour changes.
- Every change needs `npm test` to pass. Add or extend tests in `tests/` for what you change.
- Product spec: `SPEC.md`. Running log of what changed and what's next: `NOTES.md`. User feedback arrives as GitHub issues labeled `feedback`.
- Ship by committing to `main`; the workflow tests and deploys to GitHub Pages.
