# CLAUDE.md — Harmony Path

> **Read `~/app-kit/APPS.md` first** (on the owner's Mac): how the apps connect, one session per app, the `todo.json` contract for the Today hub, privacy and token rules. Update it if this change alters how apps connect.

> **Resuming / switching machines?** Read **`HANDOFF.md`** first — current build (v32), what
> changed last session, the test harness, and open tasks. This file is the stable reference;
> HANDOFF.md is the live session state.

Single-file vanilla-JS Progressive Web App that teaches vocal harmony singing. No build step,
no framework, no dependencies. Runs as an installed PWA on the user's iPhone (iOS Safari);
**headphones are assumed for every mic exercise.** Deployed on GitHub Pages (confirm URL with
the user; do not assume).

## Files — this is the whole app
- `index.html` — the entire app: HTML + CSS + a single inline `<script>` (~1700 lines).
- `sw.js` — service worker (offline cache).

There is intentionally **no** bundler, `package.json`, module system, or dependency. Node is used
only as an offline validation harness (see Testing), never at runtime.

## CRITICAL conventions — follow on every change
1. **Keep it single-file.** The one-file design is deliberate (trivial PWA deploy). Do NOT split
   into modules, add a build step, or introduce dependencies unless the user explicitly asks.
2. **Parse-check after every edit:**
   ```
   node -e "const fs=require('fs');new Function('function c(){'+fs.readFileSync('index.html','utf8').match(/<script>([\s\S]*)<\/script>/)[1]+'}');console.log('parse OK')"
   ```
3. **Bump BOTH version markers together on any shippable change** — or the PWA serves stale cache:
   - `index.html`: build marker `title="build">vN`  (confirm the current one first).
   - `sw.js`: cache constant `harmony-vN` (must match — currently **harmony-v32**).
4. **Validate scoring LOGIC with a node harness before shipping.** Parse-OK is not enough; the
   check-kinds carry real logic. (No harness is committed yet — committing one is a priority task.)
5. **Never trust green sandbox tests for anything acoustic.** See "On-device gap."
6. **Auto commit + deploy (standing instruction from the user, 2026-11-16).** When a build is
   finished and verified — both version markers bumped, parse-check OK, harness ALL GREEN, and the
   browser checks for what changed done — commit to `main` and deploy WITHOUT asking: push, poll
   `gh api repos/choonang-lab/Vocal-Harmony/pages/builds/latest` until `built`, then confirm the live
   site serves the new vN with a cache-busted curl. Record the version as live in HANDOFF.md inside
   the same commit. Then report what shipped. Still stop and ask first if any check fails, if the
   change can't be verified here and could break the app, or for anything destructive (force-push,
   history rewrite, deleting user data). The user does the on-device hard-reload and checks.

## Architecture (mental model)
- **Rendering:** view-based. Global `view` selects what `render()` paints into `#main` via
  innerHTML. Views: `today` (landing — next lesson + one-tap `startSession`), `path` (the module
  roadmap; a numeric view maps here with that module expanded), `setup`, `room` (Practice tab),
  `ref`, `prog`, `more`. **Today (v50) is a daily plan** (`renderToday`, `S.__plan`): steps tick via `planTick`
  ('walk' | 'ears' | 'voice' | 'harm' | 'mins'). A new practice path that should count must call `planTick` too —
  `markDayActive()` only ticks 'voice' when a lesson is open (`curId`). Navigation is the bottom `#tabbar` (`renderNav`): Today,
  Path, Practice, Progress, More. **More (v61, `renderMore`)** holds the range check, Reference, GitHub backup, backup
  file, theme and (last) Reset: the same order and words as the owner's other apps (`~/app-kit/DESIGN.md`, Layout
  shell). There is no top bar: every tab starts with `headHTML(context, title)`.
- **Listen on the go (v57,** `openListen`, `listenPlan`, `lsRender`): a rendered WAV for walking, at the drill's
  level and new-key setting (v67–68, `dgPlanPref`, `lsOpts`); answers
  are spoken clips in `listen/` (regenerate with macOS `say -v Samantha -r 170`, phonetic solfège) and
  must stay listed in sw.js OPTIONAL and `LS_CLIPS`. It opens with Follow the note (v70, `followRound`): the note comes
  before the pair, nothing to guess; the owner found picking a note out of two too hard. Don't make it harder until they say so. Keep every question followed by a silent gap.
- **GitHub backup + todo.json (v59,** `ghPush`, `paintGitHub`, More tab): `backupData()` (the Back up progress
  file, `{lessons:S, exported}`, no audio) goes to a PRIVATE repo as `harmony.json`; restores go through
  `applyBackup()` (file and GitHub alike). Settings in their own key `harmony_gh` {owner, repo, token}: the
  token must never enter S, a backup or todo.json. The public app repo is refused (`ghPublicRepo`, checked
  BEFORE saving; `ghOn` is false for it too). Pushes 8 s after `persist()`, on hide, on startup — only if
  `ghHashInput` (backup minus timestamp + '|' + today) changed (`harmony_gh_hash`). `ghGuard`: never overwrite a
  GitHub copy with >=3 practice days when this phone has <80% of them, unless "Back up anyway".
  **todo.json contract** (the owner's Today hub parses it; change only together with that app):
  `{"todo":{"at":ISO,"day":"YYYY-MM-DD","items":[{"t","sub"(<=80),"min","done"}],"week":{"n","aim","days":[]}}}`
  from `todoData()`: items = today's plan rows titled as on Today (`todoItems` mirrors `renderToday` — if you
  rename a plan row, change both; the harness checks the titles match); week = `meta().days` Mon–Sun, aim =
  `plan().goal`.
- **Measuring vs practising (v71):** daily work has NO score (Learn mode, the walking track). The measure is the weekly ear
  check (`openCheck`, `ck*`, `S.__chk`): 18 balanced questions, no right/wrong until the end, once per Mon–Sun week. Don't add
  retakes, hints or replays to it, or change its timing: past results would stop being comparable. The "Your ear" ladder
  (`LADR`, `skillLadder`) is five skills: 1–2 ticked by the owner (`S.__skill`), 3–4 by the check, 5 by lesson 2.2. Passing
  step 1 moves the walking track from Follow to Find (`findRound`).
- **A finished walk finishes the day (v71):** `planTick('walk')` → `dayDone`. `dayComplete` stays strict (ears + voice at home).
- **Today is the only plan (v72).** Practice is extras: add a drill to `practiceDrills()` with the ladder step it fits, never an order,
  a total time or another "daily" anything.
- **Finishing a lesson (v73, owner approved 30 Dec 2026):** once every standard the app scores is ticked, the footer shows one "Finish
  lesson" button (`gateStds`, `readyToFinish`). `advice:[i]` on a lesson marks a standard that only says "check it by listening back": shown,
  never needed. Never list a skill the app can't score there; it stays a hand tick. Checkpoints keep their recording rule.
- **Any 10 minutes finishes the day (v73):** `S.__use.secs[day]` reaching `plan().mins` gives the 'mins' tick (`dayDone`). `useClock` runs each
  second and must keep going while the owner sings without tapping (voice in the mic counts as being there). The walking track is timed by
  `lsHeard` only, so its time is never counted twice. The clock saves with `useKeep()`, not `persist()`, which would upload every few seconds.
- **Visit log (v73):** `S.__use.visits`, read by Claude in the monthly review, no screen. **A new drill must set `usScr` when it opens and be
  added to `useCounts`**, or its minutes don't count. `markDayActive(true)` = not a scored attempt, so no run is logged.
- **Answer log (v63):** every answer calls `attLog(drill, row)` (S.__att.log, cap 1000). A new drill or answer
  path must log too, or the weekly review can't see it.
- **Drill timer (v56):** every drill/lesson open starts the header countdown (`startDTimer`); a new
  drill screen should call it with its minutes. Colours follow the Personal App Kit (music violet;
  `~/app-kit/DESIGN.md`): one accent — don't reintroduce a separate checkpoint purple.
- **Theming (v40):** all colours are CSS tokens with a `:root[data-theme="dark"]` override; never
  hard-code a colour in CSS or in generated markup — add a token. Icons come from `ico(name)`
  (`ICONS`), never emoji. **Any extra `<script>` tag MUST carry an attribute** (like
  `<script id="theme-boot">`): the parse-check and the harness find the app code with the regex
  `/<script>([\s\S]*)<\/script>/`, which matches a bare `<script>` only.
- **Lesson numbers on screen come from position** (`lessonNo(id)`); ids are progress keys and must
  never change or be reused. Add a lesson by inserting it with a new id; refer to lessons by name
  in prose, never by number. `part` on a lesson starts a labelled group on the Path.
- **Speaker leak (v42):** on the phone speaker the drone leaks into the mic and makes the tuner flip
  between voice and drone. `leakCheck()` runs on every tuner start (short 3.15 kHz beep, measured with
  the analyser's frequency data — keep the beep above the 1100 Hz tracking range). Drone voices must go
  through `droneGain()` so the volume slider applies.
- **Practice days (v41):** `meta().days` is the dated practice history behind the calendar and
  the streak. **Any new scoring path must call `markDayActive()`** (the existing ones do it next to
  `persist();paintLessonLog();`) or that practice silently won't count. Show the streak with
  `curStreak()`, never `meta().streak` directly (the stored counter goes stale after a missed day).
- **Lesson screen:** the pinned Mark-mastered button is `#dFoot`, painted by `paintFooter()`; call
  it after anything that changes `s.stds` (`paintLessonLog` and the tick handlers already do).
- **Content:** `MODULES` array, each `{n, t, g, lessons:[...]}`. `n` is the module number —
  note the interlude module is `n:3.5` (a float) between 3 and 4. `FLAT` is the flattened lesson
  list; lessons unlock sequentially along it (`statusOf`).
- **State:** `st(id)` → per-lesson `{mastered, stds{}, ...}`. Persisted to localStorage key
  `harmony_lessons_v1`. Backup/Restore/Reset and GitHub backup live on More.
- **Restore merges (v61, `mergeLessons`, pure):** it never replaces S. The phone's practice stays, what only the backup
  has is added, nothing earned is taken away, and the same copy twice adds nothing. **A new store in S needs a line in
  `mergeLessons`** (and a case in the harness's `mergeTests`, which also runs 400 random pairs).
- **Auto-scoring:** a lesson may carry `auto:{checks:[...]}`. Each check has a `kind` and ticks
  specific `stds` when met (`checkMet`/`evaluateAuto`). `paintLessonLog` renders live progress.
  All standards ticked → mastery. Scored paths are ALWAYS optional, added *beside* the manual
  version, never replacing it.
- **Lock window is progressive** (`LOCK_TIERS`, `lockTierFor(id)`, `lockWindow()`): gentle ±35¢ in
  1.1–1.4, standard ±30¢ at cpA, tight ±24¢ from 2.1 on (outside a lesson: the lesson you're on).
  It drives the lamp, `pdLocked`, every `hold8` score and the 1.2 drift detector. Never hard-code
  a lock threshold again — read `lockWindow()`.
- **Daily review** (`openQuick`): auto-scored 10-trial mix on the jump engine (`jdReview`), drawn
  from `reviewPool()` (mastered skills + the current lesson's skill) and weighted toward weak or
  stale skills (`planReview`/`reviewWeight`); stats in `meta().review`. A new interval/pitch lesson
  should add its skill to `REVIEW_SKILLS` (and `REVIEW_FRONT`) or it never gets reviewed.
- **Checkpoints:** a checkpoint whose every std is auto-ticked (`cpAutoCovers` — cpA, cpB, cpC)
  passes without a recording and can be taken early as a **test-out** (`canChallenge`, opens even
  while locked). Passing ANY checkpoint masters its whole module (`passCheckpoint`). cpD/cpFinal
  can't be machine-scored and still require the recording. If you add a std to cpA–cpC, give it
  an auto check too, or it silently stops being test-out-able.

## Check kinds (the scoring engine)
`hold8`, `driftReturn`, `stepSeq`, `intervalQuiz` (listening, no mic: `choices`, `target`, `rounds`),
`jumpN` (`interval` = storage key in `s.jump`, `iv` = semitones; `cue`: root | echo | half | key;
`steady` = one root per session; `degs` = in-key degrees; with `inKey:true, interval:'key3'` = the 2.5/cpB
in-key drill: third above a random degree of a key, major or minor per `keyThirdAbove`; `'key3'`
is also its `s.jump` key), `earQuiz` (no mic), `rowRun` (with `memory:true` =
transpose-invariant sing-from-memory; else harmony-over-melody), `duet` (two-phase self-duet:
record melody, then harmonize over your own voice), `improv` (sight-harmonize over a generated
melody), plus the Module-0 range probe.
- Not a check kind: the standalone **Interval Ear Test** (v44, Practice tab, `openEarTest`) — the
  `et*` engine, sudden-death streaks stored in `S.__ear` (`best` per level+mode key, `runs` log),
  pure helpers `etPick`/`etRecord`. It never ticks lesson standards.
- **Think first (v46):** jump-drill cues hand over through `afterCue()`, never straight to
  `beginListen` — that is where the optional silent gap (`meta().think`, 0/2/4 s) lives. A new cue
  type must call `setTimeout(afterCue, …)` too. Humming in the gap sets `early` on the result only.
- Also not a check kind: the **Scale-degree drill** (v45; v49 added level 0 "Start" = do/sol, a Learn mode
  logged in `S.__deg.learn`, and the remembered `S.__deg.pref`) (`openDegTest`, `dg*`, stored in `S.__deg`):
  cadence sets a key, name the degree, a right answer resolves to do (`dgResolve`), a miss
  plays do–mi–sol then the note (v69, `dgMissPlan`). "Find do first" (v64,
  `pref.gap`, `dgNoteAt`) puts 3 s before the note, on a timer that `dgStopNote` must cancel. Today's Ears step
  opens with the saved settings (v65, `dgPlanPref`; row text `dgPlanSub`, shared with todo.json). `earLadder` (old Learn
  scores) now only gives the drill's fallback level. It reuses
  `etRecord`, `etHistoryHTML` and `streakProgHTML` — a third streak test should too.
- **Timing & blend listen-back** (v55, `TB_ITEMS`, `tbHTML(id, src, groups)`, `S.__tb.log`): a self-check
  under any recording. A new recording surface should add `tbHTML` with a stable per-take id; pass
  groups 't' when the other part is synthetic (blend can't be judged), 'tb' otherwise.
- **Monthly check-in** (v52, `openBench`, `bm*`, `S.__bench`): fixed line (row1, HIGH part), fixed key
  (`benchKey`, stored), fixed tempo — never make it follow user settings, or months stop being
  comparable. Audio lives in IndexedDB 'harmony_bench', outside Backup. `feedBM` hangs off the pitch loop.
- **Chord changes** (v53, `openChordTest`, `cd*`, `S.__chd`): Learn/Streak like the scale-degree drill;
  chords in `CD_CHORDS` (close voicings, root in the bass ≥5 semitones under). Shares `dgReady`,
  `etRecord`, `etHistoryHTML`, `streakProgHTML`, `learnRowsFor`.
- **Pick It Out** (v47, `openVoiceX`, `vx*`, `S.__vx`) is the one streak test that uses the mic:
  `feedVX` hangs off the pitch loop beside `feedJump`; `vxJudge` is its pure scorer (folds octaves,
  names the other note). It shares `etRecord`/`etHistoryHTML`/`streakProgHTML` like the others.
  v54: optional own-voice sound — one sampled "ah" (`S.__vx.voice`, IndexedDB 'vx-voice') pitch-shifted by
  playbackRate; always play pair notes through `vxNote`, never `tone` directly, or voice mode breaks.
- Shared pure scorers — **reuse, don't duplicate:** `classifyMemory` (best-fit transposition),
  `classifyHarmony` (on-harmony vs collapse-onto-melody), `classifyImprov` (consonance + direction).
- Multi-drill lessons: `rowRunOk` matches run-type to check-type so a memory run and a harmony
  run don't cross-count.

## Songs
`SONGS` registry; each note is `[melodySemi, harmonySemi, beats]` (semitones from C4).
`SONGKEY` + `curNotes()` + `setSong()` select the active song, applied per-lesson via a `song`
field. `row` = Module 3 (and 1.5, which sings its MELODY via a rowRun with `target:'mel'`);
`row1` = row's first phrase, derived (2.6); `grace` / `auralee` / `lang` = interlude module (3.5).
- `harmonySemi` is the HIGH part. The LOW part (▲/▼ switch, `TS.part`) is derived, never stored:
  `belowOf` (third below; "sol" under "do") + per-song `bfix` hand fixes, via `belowLine(song)`.
  **Always read harmony through `harmOf(n,i)`** — reading `n[1]` directly silently ignores the
  part switch. If you add or edit a song, check its below line still passes the harness
  singability guards (3rd–5th under, no leap over a 4th, no tritone); fix spots with `bfix`.

## Pitch engine
`autoCorrelate(buf, sr, minClarity)`: mic → AnalyserNode(fftSize 4096) → bounded autocorrelation,
60–1100 Hz, **first-strong-peak** (prevents octave-down errors), clarity gate 0.32 (0.2 once
locked), RMS silence floor 0.004. Verified accurate down to ~C2 (65 Hz) in the sandbox. iOS needs
a 'play-and-record' AudioSession for capture (`enterCaptureMode`/`exitCaptureMode`).

## Testing (no committed suite yet — see gaps)
Established pattern: a node CommonJS harness reads the inline script and wraps it as
`new Function('with(this){'+js+'\nreturn {...exposed fns}}')`, called against a sandbox mocking
`document`, `window.AudioContext`, `localStorage`, timers, `MediaRecorder`, `Blob`, etc. Feed
synthetic pitch samples into a run's windows, call the scorer, assert. Gotchas:
- `evaluateAuto` skips scoring if `s.mastered` — unmaster test lessons first.
- `openLesson` early-returns on a locked lesson — master its prerequisites first.
- block-scoped `let`s don't leak out of `new Function` — expose via the returned object.

## Deliberate design — do NOT "fix" these
- **Module 4** (real recordings), **5.3** (creative arrangement), **5.4** (sing with humans) are
  intentionally manual/unscored. They can't be faithfully machine-scored — no known timeline, two
  live voices, or the point is leaving the app. Leave them manual.

## Known gaps / landmines
- **Melody data — now verified (v33).** `grace` (Amazing Grace) and `auralee` (Aura Lee) were
  wrong first-draft transcriptions; corrected in v33 against cross-verified references and pinned
  in the harness (see HANDOFF "v32 → v33"). `lang` (Auld Lang Syne) melody is confirmed and its
  harmony hand-tuned to stay pentatonic. All three now trustworthy in the sandbox; the v33 fix
  still awaits an on-device singing retest.
- **No regression tests in the repo.** Highest-value early task: commit the node harness.
- **On-device acoustic gap:** ALL validation is mocked-audio in node. Timing/sync (duet playback,
  improv reaction lag), low-note clarity, and iOS AudioSession behavior can ONLY be verified by the
  user on the iPhone. Flag these explicitly; never claim them proven from a sandbox pass.
- **Deploy is manual;** the two version bumps must stay in lockstep. A small deploy script that
  bumps both and parse-checks would remove a recurring footgun.
