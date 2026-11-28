# Build notes

## 2026-11-28 · v0.1.0
- First version: Day 1/Day 2 rotation, Recover/Normal/Push check-in, easier/standard/harder versions per exercise, set logging with rest timer, +5 lb progression suggestion, history, calorie estimate with Apple Watch calibration, backup copy/restore, feedback notes.
- Installable web app: manifest, icons, offline service worker. Tests (jsdom) and GitHub Pages deploy workflow.

## 2026-11-28 · v0.2.0 · quick weights (design-agent consult)
- Each exercise version now knows its equipment: barbell (total weight), two dumbbells ("lb each"), one dumbbell, body weight.
- Quick-select chip row per exercise: barbell 45-405 in common plate jumps (45, 65, 95, 135, 185, 225...), dumbbells in 5 lb steps. Chips act on the next unfinished set and fill later sets unless you typed one by hand.
- Plate math under barbell weights ("45 bar + 45 / side").
- First time stays blank (no fake baseline); chips centre on a sensible start (bench 95, deadlift 135, press 65, row 95). Done is blocked until a weight is picked.
- Fixed: switching barbell -> dumbbell version now converts to per-dumbbell weight (135 bench -> 45 lb each floor press).
- Design review fixes: no re-render on field blur (tap was being lost on iOS); typing in the active set fills forward.

## Next
1. Confirm the Pages deploy works on iPhone and the home-screen icon installs.
2. Feedback notes -> GitHub issues (milestone 6): simplest path is a "Send to GitHub" link that opens a pre-filled new-issue page with the label `feedback`.
3. Polish from real use.
