# Workout tracker spec

Simple daily app for tracking two strength days, with easier and harder options depending on how you feel.

- **Units:** lbs. **Settings:** Recover / Normal / Push (sets every exercise; override per exercise).
- **Day 1:** bench press, goblet squat, deadlift, shoulder press. **Day 2:** rows, bicep curls, lunges, push-ups. Rotation alternates, not tied to the calendar.
- **Flow:** open -> next day shown -> pick how you feel -> log weight x reps per set, rest timer -> finish summary (time, estimated kcal vs 400 goal, comparison with last time).
- **Difficulty:** levers (sets, reps, rest, weight) plus one easier and one harder version per exercise. Recover = 2 sets, easier version, 120s rest, ~80% weight. Normal = 3 x 8-12, 90s. Push = 4 sets, harder version, 75s.
- **Progression:** if every set hit the top of the rep range, suggest +5 lb next time. Each Done set counts at the effort it was done under.
- **Calories:** MET estimate from time, effort and body weight; optional Apple Watch number calibrates future estimates. A web app cannot read Apple Health.
- **Data:** on device (localStorage). Copy/restore backup. Feedback notes for the next build.

## Milestones
1. Installable PWA, rotation, deploy
2. Session flow
3. Easier/harder versions + Recover/Push levers
4. History, last-time comparison, progression
5. Calories + Apple Watch entry + backup
6. Feedback notes -> GitHub issues loop
7. Hoops audio workout: scripted basketball session spoken through earbuds, timer driven, logs three numbers

- Milestone 8: Hoops plays a pre-recorded session file (voice plus music bed), with the phone-voice mode as fallback. Longer-term ideas in ROADMAP.md.
9. Hoops sessions: Quick 10 and Game 7 beside Opening Night, sound options (coach+music, coach only, light, beeps), spoken last-time recap, voice score entry on the results screen, per-session history and trend.
