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

## 2026-11-28 · v0.3.1 · fit-to-screen, exercise demos, taste-skill rules
- Today screen fits an iPhone 14 without scrolling (checked in headless Chrome at 390x664, 390x750 and 320x568). Day switch moved into a small button beside the title.
- Optional "Show how" on every exercise: start and end photos from free-exercise-db (public domain) looping like a GIF; side by side under reduced motion. 19 photo pairs in demos/.
- taste-skill rules adopted where they fit an app (see CLAUDE.md): one radius scale, 44px targets, press feedback, no image captions (credit in Settings footer), no violet (dark-mode blue changed).
- Fixed: hidden rest bar showed as a black strip above the tabs.
- Tests now close their windows (runner no longer hangs on the rest timer).

## 2026-11-28 · v0.3.2 · real GIF demos, deploy fix
- Demos are now real animated GIFs (8 frames, start -> end -> start with blended in-between frames, 320px, about 290 KB each, loaded only when "Show how" is tapped). Reduced motion shows the still start photo.
- Fixed: the deploy workflow never copied demos/ to the site, so demo images 404'd on the live app.

## 2026-12-10 · v0.4.0 · feedback to GitHub
- Settings has "Send to GitHub": opens a pre-filled new issue (label `feedback`) with the notes not sent yet. You still tap Submit on GitHub.
- Notes are marked "Sent" when the link is tapped (the app can't know whether the issue was submitted), so "Send again" stays available. The repo is public, so issues are too.

## 2026-12-16 · v0.4.1 · switching mid-exercise keeps your sets
- Changing version after some Done sets leaves them on their own card ("Done before you switched"); the new version gets only the sets still to do. Switching back brings them in again.
- Changing effort keeps Done sets and anything you typed or picked; if you had only tapped Done, the remaining sets follow the new effort (so Recover lowers the weight).
- Finish with nothing marked Done no longer logs a workout or flips the day.
- Saved data that can't be read is copied to `workout-tracker-unreadable` before anything is written; if the copy fails, nothing is written.

## 2026-12-16 · v0.5.0 · Hoops audio workout
- New Hoops tab: "Opening Night", a 25-minute audio basketball session run from the supplied script (intro, two warm-ups, The Ladder, Full Tank Layups, breather, Pressure Cooker, ten game-winner countdowns, cooldown).
- The iPhone's built-in speech reads the script (no audio files, no outside services, works offline). Short chimes, claps and a buzzer are generated in the app. No music bed.
- Timer-driven: one Start tap, then it runs. Screen shows the current block, time left and Pause / Skip block / End (End needs a second tap). Asks the phone to keep the screen on. Cues that are more than 20 seconds late (phone locked, app backgrounded) are skipped, not read out in a pile.
- After the session: tap ladder spot (1-5), pressure score (0-7) and game-winners (0-10). They start blank and stay blank if not picked. Saved in `hoops` inside the existing `workout-tracker` data; old data loads unchanged. Next session's intro mentions the last ladder spot. kcal is a rough estimate (6 MET).
- Today, History and lifting flow unchanged. Tests in tests/hoops.test.js use a fake clock and fake speech.
- Not checked on a real iPhone: whether speech keeps going with the screen locked, and the ringer switch. The Test voice button is there for that.

## 2026-12-16 · v0.5.1 · Hoops voice and music
- The first voice sounded robotic: the app took the first English voice, which on iPhone can be one of the old novelty "Eloquence" voices. Now those are skipped, and the best installed voice is chosen (Premium, then Enhanced/Siri, then known good names). A "Coach voice" picker on the Hoops tab lets you choose and remembers it (`hoopsVoice`).
- Lines are spoken a sentence at a time, with higher rate and pitch in the work blocks and normal delivery in the breather and cooldown; countdown numbers are punchier.
- Music: the app asks iOS to let its audio mix with other apps (`audioSession` ambient). Safari can still dip other audio while the coach speaks, which suits music in the background. It cannot control Spotify. Start your playlist first, then tap Start.
- Limit: a web page can only use the voices Safari lists, and Safari does not always list the Enhanced/Premium ones you download in Settings. A really natural voice needs pre-recorded audio files (see Next).

## Next
1. Confirm the Pages deploy works on iPhone and the home-screen icon installs.
2. Try "Send to GitHub" on the iPhone home-screen app.
3. Polish from real use.
4. Try Opening Night on the iPhone with earbuds: voice level, timing against the drills, whether the screen stays on. Tell us what to retime.
5. Hoops idea: show Hoops sessions in History; more scripted sessions (game two) once the first feels right.
6. Natural voice: generate the script as audio files (neural voice), add a music bed baked in or ducked, and play them instead of device speech. Needs a way to generate the audio and a decision on Spotify mixing, since playing audio files may pause Spotify on iPhone.


## v0.6.0 - Hoops plays the recorded session
- New `hoops-opening-night.mp3` (24:45, mono 64 kbps, ~11.9 MB): 47 ElevenLabs clips (voice Liam, eleven_v4) placed on the Hoops timeline, a synthesised music bed that ducks under the voice, claps, chimes and buzzers.
- The Hoops tab probes for the file; if it is there it plays it as one audio track and uses the audio position as the clock (pause, skip block, end, results all work). If the file is missing or blocked it falls back to the phone-voice mode from v0.5.x.
- The recorded track has no "last time you reached spot N" line.
- `sw.js` no longer intercepts Range (media) requests, cache bumped to v3. Audio is streamed, not cached, so it needs signal.
- Not verified on a real iPhone: lock-screen playback, whether starting the audio pauses Spotify, background behaviour.
- Roadmap ideas (other sports, real coaches and players, iconic NBA moments) are in ROADMAP.md.
- The clips are not in the repo; to rebuild the track the source clips and `assemble.py` are needed (kept outside the repo for now).

## v0.7.0 - Hoops calories and effort
- Results screen asks "How hard was it?" (Easy 5, Solid 6.5, All out 8 MET; Solid is preselected). kcal = MET x body weight x hours x the same Apple Watch calibration factor the lifting estimate uses.
- Optional Apple Watch calories box on the results screen; a valid reading (20-2000) is saved with the session and added to the shared calibration list (`S.cal`).
- Hoops sessions now appear in History (list and totals) with effort and kcal; the Hoops "Last time" card shows minutes and kcal.
- Effort and watch fields are optional on records, so older saved sessions still load and display.
- Calibration is shared between lifting and Hoops, so a watch reading from one nudges the other. If that turns out to be too blunt, split `S.cal` by activity.

## v0.8.0 - Hardening for other people
- Removed Google Fonts (it sent every user's IP to Google); system fonts only. Look changes slightly.
- Content-Security-Policy meta: nothing loads from outside the app; `base-uri`/`form-action` locked. At deploy, `tools/csp-hash.js` swaps `'unsafe-inline'` for the script's SHA-256, so injected script can't run (checked in real Chrome). Any edit to the inline script changes the hash automatically.
- Saved data and pasted backups are validated (`clean()`): wrong types and out-of-range values are skipped, prototype keys ignored, size capped. Anything skipped leaves the original copied aside under `workout-tracker-unreadable`; an import first copies the current data to `workout-tracker-before-import`. A banner on Today says if items were skipped.
- `esc()` also escapes single quotes. A global error banner replaces a blank screen. Service worker only caches good same-origin 200 responses (cache v4).
- Settings: privacy and "not medical advice" text; Hoops screen: safety line.
- CI: `npm audit` (non-blocking), Dependabot monthly for npm and Actions.
- New tests: `tests/security.test.js`.
- NOT done / for you to decide before sharing widely: see "Before sharing" below.

### Before sharing
- ElevenLabs free plan terms: free-tier output generally needs attribution and does not allow commercial use. Check the current terms; if the app is public or ever paid, use a plan with a commercial licence for the recorded voice (or re-record).
- No server means no accounts, no rate limits, nothing to breach, but also no crash reporting or analytics. Feedback is GitHub issues only.
- GitHub Pages cannot set HTTP security headers (so CSP is a meta tag; `frame-ancestors`/clickjacking protection is not available there). Moving to Cloudflare Pages or Netlify would allow real headers.
- iPhone lock-screen audio, Spotify interaction and offline use are still untested on a real device.
- Privacy policy page, app name/trademark check ("Opening Night" is generic), and a support contact are not written.

## v0.9.0 - Sessions, sound options, voice scores, recap
- Hoops tab has a session picker: Opening Night (25 min), Quick 10 (11 min, reuses Opening Night clips plus a new intro and outro) and Game 7 (16 min, original story: down twelve in the finals, narration between the Ladder, Pressure Cooker and Game Winner). Everything in the story is invented; no real players, teams or league names.
- Sound options: Coach + music (default), Coach only (no music bed, for playing your own music; sets the iOS audio session to `ambient`), Light coach and Beeps + music (Opening Night only). Light drops the eight long explanation clips (intro, drill rules); Beeps keeps only music, chimes, claps, buzzers and the countdown.
- Spoken recap: Opening Night plays `hoops-recap-N.mp3` once around 0:33 ("Last time you made it to spot N") when a previous session has a ladder score. It is a separate short audio on top of the track, so it is not ducked against the music.
- Results screen: "Say your scores" uses the browser's speech recognition (`webkitSpeechRecognition`) after the session, not during it (a live mic could drop Bluetooth earbuds into phone-call quality). Say "ladder 4, pressure 6, winners 3"; tapping the numbers always works. Number-then-keyword phrasing is only partly supported. Home-screen web apps on iOS may block the mic; the screen says so and falls back to taps.
- Records saved with `id` (`opening-night`, `quick-10`, `game-7`); old records without an id count as Opening Night. History names the session; the Hoops tab shows "Last time" and a 5-session trend per session.
- New settings `hoopsSess` and `hoopsMode` are validated on load. Deploy now copies `hoops-*.mp3`.
- Audio is rebuilt with `tools/assemble-hoops-sessions.py` (needs the source clips, kept outside the repo): variants full, voice, light, beeps per session. About 58 MB of audio in the repo; none of it is cached offline.
- ElevenLabs free-plan characters used: about 1,450 for the 15 new clips (about 2,700 left until it resets around Jan 15).
- Not verified on a real iPhone: Coach only alongside Spotify, mic permission in the home-screen app, recap timing by ear.
- Earbud-tap scoring (next/previous track) was not built: voice entry replaced it.
- Heart-rate-zone coaching and camera shot tracking were looked at and skipped (iOS web apps cannot read Apple Watch heart rate; camera tracking is a native-app job).

## v0.9.1 - Coach only was silent
- Coach only used the iOS `ambient` audio type, which obeys the silent switch and can be silent in a home-screen app, so the coach could not be heard. It now uses `playback` (always audible; starting it pauses Spotify). A new 'Other audio' choice, Mix (experimental), brings back `ambient`. Saved as `hoopsMix`.
- The audio files themselves were checked and do contain the coach voice.

## v0.9.2 - QA agent and two bugs it found
- New `npm run qa` (`tools/qa.js`): checks version/notes match, assets and audio files exist, audio length and mono match the session table, session blocks are contiguous, design and safety rules from CLAUDE.md (no violet, `[hidden]` rule, CSP, no eval, no inline handlers, storage key), then five seeded random-click runs (400 clicks each with odd inputs) that must produce no JS errors and leave saved data that reloads cleanly. CI runs it after `npm test`.
- `.claude/agents/qa.md` is the QA agent definition (run it with "use the qa agent"); `tools/layout-check.py` does the headless-Chrome layout check at the three phone sizes and is run by the agent when Playwright is installed.
- Bugs found and fixed: typing a number like 1.2.3 or 0000000 was saved and made the in-progress workout unreadable on next launch (now cleaned to one dot, no leading zeros); typing a huge weight crashed the plate display (weight now capped at 1500, reps at 999, plates say "Too heavy to load"); a huge rep count was saved and then rejected on the next launch as "unreadable". Tests: `tests/qa-regressions.test.js`.

## v0.9.3 - Lock-screen audio hardening and a test
- Reports say a plain `<audio>` element can keep playing on a locked iPhone, including from the home screen, when the audio session is `playback`. We already did that, so the cause on the user's phone is not confirmed.
- Changes that remove likely causes: the spoken recap no longer starts while the screen is locked (a second audio element ending in the background can close the page's audio session); the main audio element is now attached to the page with `playsinline`; `mediaSession.playbackState` is kept in sync.
- New Hoops "Lock-screen test" card: plays the Quick 10 track and logs play, pause, stall and screen events (checks every 10 s), so we can see exactly what iPhone did when the phone locked. Needs the user to run it and report the log.
- Known iOS limits to remember: Web Audio (AudioContext) is suspended on lock, so this app must stay on plain audio elements; a paused web app can stop responding to lock-screen controls after about 30 s.

## 2026-12-17 · v0.9.4 · sets keep the effort they were done at
- Changing an exercise's effort part way no longer relabels the sets you had already marked Done.
- The next suggestion goes by your non-Recover sets when there are any, and does not add 5 lb if you mixed Recover sets with other sets.
- Also fixed: reloading on the finish screen made every lift say "first time" and kept a watch calorie entry out of History.
- Older saved workouts load unchanged and give the same suggestions as before.
- Shipped to GitHub Pages (deploy run passed) and the preview artifact was updated from v0.4.1. The Fitness App project mirror was not updated (no tool for project docs in the nightly run), and the live page could not be opened from the build machine.
- Next: the Next list above (most items need a try on the iPhone). Six Dependabot pull requests are open; not merged.
