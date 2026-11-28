# Rules for agents working on this repo

- Personal daily-use workout tracker for one person on iPhone. Keep it simple and fast to use mid-workout.
- Single-file app in `index.html`. No frameworks, no accounts, no external services beyond GitHub Pages.
- Units are lbs. Three settings: Recover / Normal / Push.
- Never lose the user's data: localStorage key `workout-tracker` must survive every update. Migrate old data forward; never reset it. Bump `VERSION` in index.html when behaviour changes.
- Every change needs `npm test` to pass. Add or extend tests in `tests/` for what you change.
- Product spec: `SPEC.md`. Running log of what changed and what's next: `NOTES.md`. User feedback arrives as GitHub issues labeled `feedback`.
- Ship by committing to `main`; the workflow tests and deploys to GitHub Pages.

## Design rules (adapted from taste-skill, github.com/leonxlnx/taste-skill, MIT)
The full skill targets marketing websites; only these rules apply to this app:
- One system: one button style per role, controls radius 12, cards radius 16, one link look.
- Every tap target at least 44px tall; buttons give press feedback (scale .97 on press, off under reduced motion).
- No captions under images; photo credits live in one line (Settings footer).
- No violet or lavender anywhere in the palette.
- Under reduced motion everything rests and nothing stays hidden.
- Verify in a real browser (headless Chrome) at 390x664 (Safari), 390x750 (home screen) and 320x568: no sideways scroll, Today screen fits without scrolling at 390 wide.
- Elements with the `hidden` attribute must also have a `[hidden]{display:none}` rule when their class sets display.
