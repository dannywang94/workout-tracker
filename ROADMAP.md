# Roadmap (ideas, not commitments)

Owner's long-term ideas. Nothing here is built yet; NOTES.md has the short-term Next list.

## 1. More sports
- Same engine as Hoops: a timeline of blocks and cues, recorded voice, built-in music, results logged to history.
- Candidates: soccer (footwork and finishing), tennis, running intervals, boxing/shadow work, hockey off-ice.
- Needs: make the session plan data (a list of blocks and clips) rather than hardcoded, so a new sport is a new script plus audio, not new code.

## 2. Real coaches and players
- Replace the single synthetic coach with real coaches and players recording their own sessions.
- Needs: agreements and pay terms (voice and name licensing, who owns the recordings), a simple recording guide (script format, clip-by-clip so they can re-record one line), and a quality pass on audio.
- Cheapest first step: one local coach records the Opening Night script as a pilot; compare it with the synthetic voice.
- Until then, never present the synthetic voice as a real person.

## 3. Iconic NBA moments, relived
- Idea: sessions built around famous moments (for example the flu game): a story narrated as you do the matching drills, with the game's pacing as the workout structure.
- Watch out: NBA and team names, logos, footage, game audio and player names and likenesses are licensed. Without a licence, stick to original narration about the situation and skills ("a legend plays sick and still takes over the fourth quarter") and avoid real names, quotes, footage and imitation voices. Real licensing or partnerships with players would unlock the real thing.
- Do a legal check before shipping anything that names a real player or league.

## 4. Smaller product ideas
- Choose the session length (10, 20, 25 min) and a skills focus (handles, shooting, conditioning). (Quick 10 and Game 7 exist since v0.9.0; focus options do not.)
- More sessions with progress across them: three sessions and a per-session trend exist; more scripts and spoken PR callbacks are open.
- Offline: cache the session audio so it works without signal (currently streamed; the service worker skips audio requests).
- Per-session music styles; a lighter mix with less music.
- Reuse the same clip for repeated lines to keep recording costs down (done for the countdown).

## 5. Audio ideas from app research (Dec 2026)
- Done in v0.9.0: spoken last-time recap, talk levels, voice score entry, story session, more sessions and trends.
- Open: recap lines for pressure score and winners; spoken streaks and PR callbacks; audio cheers or messages from friends and coaches (Nike Run Club does this); a 'Quick 10' skill-focus variant per drill.
- Skipped for now: heart-rate-zone coaching (Apple Watch heart rate is not readable by web apps) and camera shot tracking with spoken feedback (HomeCourt, Pillar Vision; a native-app project).
