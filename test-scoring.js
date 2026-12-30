/* 和声 · Harmony Path — offline scoring harness
   ------------------------------------------------------------------
   Node-only regression tests for the auto-scoring LOGIC. No runtime
   dependency, no build step — the app stays single-file. This reads the
   inline <script> out of index.html, boots it inside a mocked-DOM sandbox,
   and exercises the pure scorers + checkMet/evaluateAuto against synthetic
   pitch samples.

   Run:  node test-scoring.js        (exit 0 = all green, 1 = a failure)

   What it does NOT prove (see CLAUDE.md "On-device gap"): anything acoustic
   — real mic capture, iOS AudioSession, duet playback sync, low-note clarity,
   improv reaction lag. All audio here is synthetic. Those need the iPhone.
*/
'use strict';
const fs = require('fs');
const path = require('path');

/* ---------------------------------------------------------------- */
/* 1. Extract the inline script (same regex as CLAUDE.md parse-check) */
/* ---------------------------------------------------------------- */
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const m = html.match(/<script>([\s\S]*)<\/script>/);
if (!m) { console.error('FATAL: could not find <script> block in index.html'); process.exit(1); }
const js = m[1];

/* ---------------------------------------------------------------- */
/* 2. Sandbox — mock just enough DOM/host for the script to boot.    */
/*    The script runs init()/render() at load; everything it touches */
/*    there is a stub. None of the scorers need real audio.          */
/* ---------------------------------------------------------------- */
function stubEl() {
  return {
    innerHTML: '', textContent: '', value: '', className: '', scrollTop: 0,
    disabled: false, checked: false, files: [], style: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {}, removeEventListener() {}, appendChild() {}, removeChild() {},
    remove() {}, setAttribute() {}, getAttribute() { return null; },
    querySelector() { return stubEl(); }, querySelectorAll() { return []; },
    getContext() { return null; }, click() {}, focus() {}, blur() {},
    scrollIntoView() {}, closest() { return null; },
    getBoundingClientRect() { return { width: 0, height: 0, top: 0, left: 0 }; }
  };
}
class FakeAudioContext {
  constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
  createOscillator() { return { frequency: { value: 0, setValueAtTime() {} }, type: '', connect() {}, start() {}, stop() {} }; }
  createGain() { return { gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  createBuffer() { return {}; }
  createBufferSource() { return { buffer: null, connect() {}, start() {}, stop() {} }; }
  createAnalyser() { return { fftSize: 0, frequencyBinCount: 1024, getFloatTimeDomainData() {}, connect() {} }; }
  createMediaStreamSource() { return { connect() {} }; }
  decodeAudioData() { return Promise.resolve({}); }
}
const _ls = {};
const sandbox = {
  document: {
    getElementById: () => stubEl(), querySelector: () => stubEl(),
    querySelectorAll: () => [], createElement: () => stubEl(),
    addEventListener() {}, removeEventListener() {},
    body: stubEl(), documentElement: stubEl()
  },
  window: {
    AudioContext: FakeAudioContext, webkitAudioContext: FakeAudioContext,
    addEventListener() {}, removeEventListener() {}, scrollTo() {},
    matchMedia: () => ({ matches: false, addListener() {}, addEventListener() {} }),
    MediaRecorder: undefined
  },
  navigator: {},                 // no serviceWorker / audioSession / mediaDevices
  localStorage: {
    getItem: (k) => (k in _ls ? _ls[k] : null),
    setItem: (k, v) => { _ls[k] = String(v); },
    removeItem: (k) => { delete _ls[k]; },
    clear: () => { for (const k in _ls) delete _ls[k]; }
  },
  setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
  requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
  URL: { createObjectURL: () => 'blob:', revokeObjectURL: () => {} },
  confirm: () => false, alert: () => {},
  console
};

/* ---------------------------------------------------------------- */
/* 3. Boot the script and expose the scoring surface.                */
/*    `with(this)` makes sandbox props act as globals; block-scoped   */
/*    top-level fns/lets don't leak, so we hand them back explicitly. */
/* ---------------------------------------------------------------- */
const EXPOSE = [
  'classifyMemory', 'classifyHarmony', 'classifyImprov',
  'checkMet', 'evaluateAuto', 'autoChecks',
  'rowRunOk', 'rowScore', 'rowFold', 'improvScore', 'improvRunOk', 'holdScore',
  'holdOffDroneOk', 'holdOnDroneOk', 'setTarget', 'holdTargetSemi',
  'stepRetarget', 'freq', 'clearTarget', 'centsToTarget',
  'keyThirdAbove', 'KEY_DEGS', 'cpAutoCovers', 'canChallenge', 'passCheckpoint',
  'nextLessonId', 'moduleOf', 'droneLesson', 'renderToday',
  'LOCK_TIERS', 'lockTierFor', 'lockWindow',
  'REVIEW_SKILLS', 'reviewPool', 'reviewWeight', 'planReview', 'recordReview',
  'belowOf', 'belowLine', 'harmOf', 'rowRunOk', 'setPart',
  'meta', 'markDayActive', 'curStreak', 'calendarHTML', 'reviewAccHTML', 'dstr', 'todayStr', 'yestStr',
  'leakVerdict', 'LEAK_DB', 'droneGain', 'setDroneVol',
  'lessonNo', 'micLesson', 'jumpChecks', 'ANCHORS', 'iqDeck', 'etPick', 'etRecord', 'etKey', 'ET_LEVELS', 'IQ_SHORT', 'IQ_NAMES', 'DG_LEVELS', 'DG_NUM', 'DEGN', 'dgPickKey', 'dgResolve', 'streakProgHTML', 'thinkOf', 'thinkSecs', 'setThink', 'afterCue', 'beginListen', 'feedJump', 'jumpDrillHTML', 'VX_LEVELS', 'vxPick', 'vxJudge', 'vxRange', 'rtSingId', 'rtThinkDefault', 'routineHTML', 'dgReady', 'degStore', 'dgNoteAt', 'DG_GAP', 'dgPlay', 'startDG', 'answerDG', 'stopDG', 'toggleDGGap', 'toggleDGMove', 'setDGLevel', 'dgLoadPref', 'openDegFromPlan', 'dgPlanPref', 'dgPlanSub', 'ladderHTML', 'lsOpts', 'lsMixHTML', 'dgMissPlan', 'dgMissHTML', 'dgPlayMiss', 'dgAgain', 'keyName', 'planSteps', 'plan', 'weekStartOf', 'dayComplete', 'weekInfo', 'dayCounts', 'earsOnlyRun', 'planOffer', 'planStatus', 'levelPassed', 'earLadder', 'addDays', 'pdate', 'planTick', 'benchKey', 'benchDue', 'benchCompare', 'benchWindows', 'bench', 'benchTodayHTML', 'benchProgHTML', 'classifyHarmony', 'BM_BPM', 'CD_CHORDS', 'CD_LEVELS', 'cdNotes', 'cdMelody', 'cdPickKey', 'chdStore', 'learnRowsFor', 'cdGuideHTML', 'vxRate', 'vxSampleSemi', 'vxSampleCheck', 'vxVoiceRows', 'vxVoiceHTML', 'vxStore', 'vxPref', 'vxKeyNow', 'attLog', 'attStore', 'ATT_CAP', 'dtFmt', 'lessonMin', 'listenPlan', 'lsTotal', 'LS_CLIPS', 'LS_SLOT', 'TB_ITEMS', 'tbScore', 'tbRates', 'tbFocus', 'tbSet', 'tbHTML', 'tbEntry', 'tbStore', 'tbProgHTML', 'earProgHTML', 'dgGuideHTML', 'etHistoryHTML',
  'setGoal', 'gateStds', 'gateMet', 'readyToFinish', 'openLesson', 'markMastered', 'paintLessonLog', 'useStore', 'useStart', 'useVisit', 'usePlace', 'useCounts', 'useSecs', 'useAdd', 'useIdle', 'useClock', 'useLineHTML', 'mergeUse', 'lsHeard', 'openDegTest', 'openListen', 'togglePlanStep', 'setPlanMins', 'weekInfo', 'planOffer', 'earsOnlyRun',
  'practiceDrills', 'reviewReady', 'renderRoom', 'renderPath', 'voiceSub', 'skillLadder', 'setSkill', 'dayDone', 'ckPassed', 'ckLevel', 'ckDue', 'ckDeck', 'ckMark', 'ckMsg', 'ckWeak', 'ckResultHTML', 'ckTodayHTML', 'ckProgHTML', 'openCheck', 'startCK', 'ckAnswer', 'stopCK', 'closeDetail', 'findRound', 'finishLearnDG', 'lsCheck', 'CK_ZONES',
  'ghPublicRepo', 'ghHash', 'ghHashInput', 'ghDaysOf', 'ghGuard', 'todoItems', 'todoWeek', 'todoData', 'backupData', 'applyBackup', 'mergeLessons', 'restoredMsg', 'renderMore', 'headHTML', 'levelPassed', 'dayComplete', 'ghPush', 'ghOn', 'GHK', 'GHH',
  'winMidOf', 'medOf', 'st', 'isMastered', 'statusOf', 'lessonById',
  'curNotes', 'setSong', 'MODULES', 'SONGS', 'FLAT', 'TS'
];
const wrapper = new Function(
  'with(this){\n' + js +
  '\n;return {' + EXPOSE.join(',') +
  ',setUs:function(o){if("tap" in o)usTap=o.tap;if("voice" in o)usVoice=o.voice;if("tick" in o)usTick=o.tick;if("scr" in o)usScr=o.scr;if("drone" in o)droneNodes=o.drone;if("cur" in o)curId=o.cur;if("play" in o){lsPos=o.play[0];lsT0=o.play[1];}},getUs:function(){return {scr:usScr,at:usAt};},getCk:function(){return {active:ckActive,state:ckState,i:ckI,qs:ckQs,lv:ckLv};},setLs:function(a,armed){lsAudio=a;lsArmed=armed;},getArmed:function(){return lsArmed;},getDg:function(){return {key:dgKey,lights:dgLights.length,level:dgLevel,learn:dgLearn,state:dgState,gap:dgGap,move:dgMove,deg:dgDeg};},getJd:function(){return {state:jdState,early:jdEarly,results:jdResults};},setJd:function(o){jdActive=o.active!==false;jdState=o.state||"idle";jdReview=!!o.review;jdTgt=o.tgt;jdRoot=o.root;jdIv=o.iv;jdCue=o.cue||"root";jdInKey=false;jdResults=[];jdTrial=1;jdTrials=10;jdEarly=0;jdCap=[];},getS:function(){return S;},setS:function(v){S=v;},getKey:function(){return SONGKEY;},getTgt:function(){return pdTargetHz;}};}'
);
let A;
try { A = wrapper.call(sandbox); }
catch (e) { console.error('FATAL: script failed to boot in sandbox:\n', e); process.exit(1); }

/* ---------------------------------------------------------------- */
/* 4. Tiny assertion framework (no deps).                            */
/* ---------------------------------------------------------------- */
let pass = 0, fail = 0; const fails = [];
function ok(cond, msg) { if (cond) { pass++; } else { fail++; fails.push(msg); console.log('  ✗ ' + msg); } }
function eq(a, b, msg) { ok(a === b, msg + '  (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
function group(name) { console.log('\n• ' + name); }

/* ---------------------------------------------------------------- */
/* 5. Synthetic-audio builders.                                      */
/*    Windows/samples mirror what startRowRun / genMelody produce.   */
/* ---------------------------------------------------------------- */
const semiToHz = (s) => 440 * Math.pow(2, ((s + 60) - 69) / 12);   // s = semitones from C4
/* Contiguous per-note windows, exactly like rowWindows. */
function buildWins(notes, bpm, key) {
  const beat = 60 / (bpm || 96); let t = 0; const wins = [];
  notes.forEach((n) => { const d = n[2] * beat; wins.push({ start: t, end: t + d, mel: n[0] + (key || 0), harm: n[1] + (key || 0) }); t += d; });
  return wins;
}
/* Improv windows carry only .mel (melody the app generated). */
function buildImvWins(mel, bpm) {
  const beat = 60 / (bpm || 96); let t = 0; const wins = [];
  mel.forEach((n) => { const d = n[1] * beat; wins.push({ start: t, end: t + d, mel: n[0] }); t += d; });
  return wins;
}
/* pick(win,i) → hz to "sing" in that window, or null to stay silent (a gap).
   Places 4 samples inside the scoring window [start+lag, end+lag]. */
function makeSamples(wins, pick) {
  const out = [];
  wins.forEach((w, i) => {
    const hz = pick(w, i); if (hz == null) return;
    for (let k = 0; k < 4; k++) out.push({ t: w.start + 0.2 + k * 0.03, hz });
  });
  return out;
}
const semis = { unison: 0, min3: 3, maj3: 4, p4: 5, p5: 7, min6: 8, maj6: 9, maj2: 2 };

/* fresh per-lesson state, never mastered (so evaluateAuto/checkMet score it) */
function freshState(id) {
  const S = A.getS();
  delete S[id];
  const s = A.st(id);            // recreates {mastered:false, stds:{}, ...}
  return s;
}

/* ================================================================ */
/*  TESTS                                                            */
/* ================================================================ */
const ROW = A.SONGS.row.notes, ROWBPM = A.SONGS.row.bpm;

/* ---- classifyMemory: transpose-invariant "did they sing the LINE" ---- */
group('classifyMemory (sing-from-memory, any key)');
{
  const wins = buildWins(ROW, ROWBPM);
  // sing the harmony line dead-on
  let r = A.classifyMemory(wins, makeSamples(wins, (w) => semiToHz(w.harm)), 'harm', 0.7);
  ok(r.clean, 'exact harmony line → clean');
  eq(r.mem, true, 'result tagged mem:true');
  ok(r.pct >= 95, 'exact line scores ~100% (got ' + r.pct + ')');
  // same line transposed up a whole step — still the right LINE
  r = A.classifyMemory(wins, makeSamples(wins, (w) => semiToHz(w.harm + 2)), 'harm', 0.7);
  ok(r.clean, 'harmony line transposed +2 semis → still clean (transpose-invariant)');
  // a flat monotone is not the line
  r = A.classifyMemory(wins, makeSamples(wins, () => semiToHz(4)), 'harm', 0.7);
  ok(!r.clean, 'monotone drone → not the line → not clean');
  // total silence
  r = A.classifyMemory(wins, [], 'harm', 0.7);
  ok(!r.clean, 'silence → not clean');
  eq(r.gap, wins.length, 'silence → every window a gap');
}

/* ---- classifyHarmony: absolute, penalises collapse onto the melody ---- */
group('classifyHarmony (hold your line over the melody)');
{
  const wins = buildWins(ROW, ROWBPM);
  let r = A.classifyHarmony(wins, makeSamples(wins, (w) => semiToHz(w.harm)), 0.62, 0.18);
  ok(r.clean, 'exact harmony over melody → clean');
  eq(r.collapse, 0, 'no collapses when singing the harmony');
  eq(r.mem, false, 'result tagged mem:false');
  // sing the MELODY instead = collapse
  r = A.classifyHarmony(wins, makeSamples(wins, (w) => semiToHz(w.mel)), 0.62, 0.18);
  ok(!r.clean, 'singing the melody line → collapse → not clean');
  ok(r.collapse > Math.floor(wins.length * 0.18), 'collapses exceed the collapseMax budget');
  // a single slip stays under budget
  r = A.classifyHarmony(wins, makeSamples(wins, (w, i) => semiToHz(i === 0 ? w.mel : w.harm)), 0.62, 0.18);
  ok(r.clean, 'one slip onto the melody (within budget) → still clean');
  eq(r.collapse, 1, 'that slip is counted (collapse=1)');
}

/* ---- classifyImprov: consonance + correct side, no doubling ---- */
group('classifyImprov (sight-harmonize above / below)');
{
  const mel = [[0, 2], [2, 2], [4, 2], [5, 2], [7, 2], [9, 2], [7, 2], [0, 2]];
  const wins = buildImvWins(mel, 96);
  // a third above every note
  let r = A.classifyImprov(wins, makeSamples(wins, (w) => semiToHz(w.mel + semis.maj3)), 'above');
  ok(r.clean, 'a third above throughout → clean');
  // sing in unison = doubling the tune, not harmony
  r = A.classifyImprov(wins, makeSamples(wins, (w) => semiToHz(w.mel)), 'above');
  ok(!r.clean, 'unison with the melody → doubling → not clean');
  ok(r.doubling / r.total > 0.3, 'doubling flagged over threshold');
  // third BELOW when we were asked for above
  r = A.classifyImprov(wins, makeSamples(wins, (w) => semiToHz(w.mel - semis.maj3)), 'above');
  ok(!r.clean, 'harmonising on the wrong side → not clean');
  ok(r.wrongdir / r.total > 0.3, 'wrong-direction flagged');
  // a major 2nd above = dissonant clash
  r = A.classifyImprov(wins, makeSamples(wins, (w) => semiToHz(w.mel + semis.maj2)), 'above');
  ok(!r.clean, 'seconds above → clash → not clean');
  // dir:'below' path works symmetrically
  r = A.classifyImprov(wins, makeSamples(wins, (w) => semiToHz(w.mel - semis.maj3)), 'below');
  ok(r.clean, 'a third below with dir:below → clean');
}

/* ---- rowRunOk: memory and harmony runs must NOT cross-count ---- */
group('rowRunOk (run-type must match check-type)');
{
  const wins = buildWins(ROW, ROWBPM);
  const memRes = A.classifyMemory(wins, makeSamples(wins, (w) => semiToHz(w.harm)), 'harm', 0.7);
  const harmRes = A.classifyHarmony(wins, makeSamples(wins, (w) => semiToHz(w.harm)), 0.62, 0.18);
  ok(memRes.clean && harmRes.clean, 'precondition: both runs are clean');
  const memCheck = { kind: 'rowRun', memory: true, onPct: 0.7 };
  const harmCheck = { kind: 'rowRun', onPct: 0.62, collapseMax: 0.18 };
  ok(A.rowRunOk(memCheck, memRes), 'memory run satisfies memory check');
  ok(A.rowRunOk(harmCheck, harmRes), 'harmony run satisfies harmony check');
  ok(!A.rowRunOk(harmCheck, memRes), 'memory run does NOT satisfy a harmony check');
  ok(!A.rowRunOk(memCheck, harmRes), 'harmony run does NOT satisfy a memory check');
}

/* ---- rowScore consecutive vs cumulative counting ---- */
group('rowScore (need / consecutive)');
{
  const cleanH = { clean: true, mem: false }, dirtyH = { clean: false, mem: false };
  const s = { rows: { runs: [cleanH, dirtyH, cleanH, cleanH] } };
  const cNeed1 = { kind: 'rowRun', onPct: 0.62 };
  const cNeed3c = { kind: 'rowRun', need: 3, consecutive: true, onPct: 0.62 };
  eq(A.rowScore(cNeed1, s), 3, 'cumulative count of clean harmony runs');
  eq(A.rowScore(cNeed3c, s), 2, 'consecutive count from the end stops at the dirty run');
  const s2 = { rows: { runs: [cleanH, cleanH, cleanH] } };
  eq(A.rowScore(cNeed3c, s2), 3, 'three clean in a row → consecutive=3');
}

/* ---- checkMet across every kind, via synthetic per-lesson state ---- */
group('checkMet (all check kinds)');
{
  // hold8 — cumulative and consecutive
  eq(A.checkMet({ kind: 'hold8', need: 3 }, { attempts: [{ pass: true }, { pass: false }, { pass: true }, { pass: true }] }), true, 'hold8 cumulative meets need=3');
  eq(A.checkMet({ kind: 'hold8', need: 3, consecutive: true }, { attempts: [{ pass: true }, { pass: false }, { pass: true }, { pass: true }] }), false, 'hold8 consecutive: only 2 from the end < 3');
  // driftReturn
  eq(A.checkMet({ kind: 'driftReturn', need: 2 }, { drReps: 2 }), true, 'driftReturn meets need');
  eq(A.checkMet({ kind: 'driftReturn', need: 2 }, { drReps: 1 }), false, 'driftReturn short of need');
  // stepSeq require: inTune / lock / both
  const reps = [{ shape: true, inTune: true, lock: false }, { shape: true, inTune: true, lock: true }];
  eq(A.checkMet({ kind: 'stepSeq', require: 'inTune', need: 2 }, { steps: { reps } }), true, 'stepSeq inTune ×2');
  eq(A.checkMet({ kind: 'stepSeq', require: 'lock', need: 2 }, { steps: { reps } }), false, 'stepSeq lock only 1 → fails need=2');
  eq(A.checkMet({ kind: 'stepSeq', require: 'both', need: 1 }, { steps: { reps } }), true, 'stepSeq both (inTune+lock) ×1');
  // jumpN keyed by interval
  eq(A.checkMet({ kind: 'jumpN', interval: 4, need: 8 }, { jump: { '4': { bestPasses: 8 } } }), true, 'jumpN 8/10 on the 3rd');
  eq(A.checkMet({ kind: 'jumpN', interval: 4, need: 8 }, { jump: { '4': { bestPasses: 7 } } }), false, 'jumpN 7 < need 8');
  eq(A.checkMet({ kind: 'jumpN', interval: 7, need: 7 }, { jump: { '4': { bestPasses: 10 } } }), false, 'jumpN reads the RIGHT interval (5th absent → fail)');
  // earQuiz
  eq(A.checkMet({ kind: 'earQuiz', need: 6 }, { ear: { bestCorrect: 6 } }), true, 'earQuiz meets need');
  // duet requires BOTH phases
  eq(A.checkMet({ kind: 'duet' }, { duet: { melOk: true, harmOk: true } }), true, 'duet: melody + harmony both pass');
  eq(A.checkMet({ kind: 'duet' }, { duet: { melOk: true, harmOk: false } }), false, 'duet: harmony phase failed → not met');
  // improv
  eq(A.checkMet({ kind: 'improv', need: 1 }, { improv: { runs: [{ clean: true }] } }), true, 'improv: one clean run meets need');
  eq(A.checkMet({ kind: 'improv', need: 1 }, { improv: { runs: [{ clean: false }] } }), false, 'improv: no clean run → not met');
  // unknown kind is safe
  eq(A.checkMet({ kind: 'nope' }, {}), false, 'unknown kind → false');
}

/* ---- evaluateAuto integration: passing runs tick the right stds ---- */
group('evaluateAuto → stds (lesson 3.2, two harmony checks)');
{
  const L = A.lessonById('3.2');
  const s = freshState('3.2');
  const wins = buildWins(ROW, ROWBPM);
  const good = A.classifyHarmony(wins, makeSamples(wins, (w) => semiToHz(w.harm)), 0.62, 0.18);
  s.rows = { runs: [good, good, good] };          // three clean, consecutive
  A.evaluateAuto(L, s);
  eq(s.stds[0], true, '3.2 std[0] ticked by need:1 harmony check');
  eq(s.stds[1], true, '3.2 std[1] ticked by need:3 consecutive check');
  ok(L.stds.every((_, i) => s.stds[i]), 'all 3.2 standards satisfied → ready to master');
}

/* ---- evaluateAuto: a memory run alone must NOT tick a harmony std ---- */
group('evaluateAuto cross-count guard (song lesson S1 · Amazing Grace)');
{
  const L = A.lessonById('S1');
  A.setSong('grace');
  const notes = A.SONGS.grace.notes, bpm = A.SONGS.grace.bpm;
  const wins = buildWins(notes, bpm);
  // Only a memory run so far → std[0] (memory) yes, std[1] (harmony-over-melody) no.
  const s = freshState('S1');
  const memRun = A.classifyMemory(wins, makeSamples(wins, (w) => semiToHz(w.harm)), 'harm', 0.7);
  s.rows = { runs: [memRun] };
  A.evaluateAuto(L, s);
  eq(s.stds[0], true, 'S1 std[0] ticked by the memory run');
  ok(!s.stds[1], 'S1 std[1] NOT ticked — a memory run cannot satisfy the harmony check');
  // Now add a harmony run → std[1] ticks too.
  const harmRun = A.classifyHarmony(wins, makeSamples(wins, (w) => semiToHz(w.harm)), 0.62, 0.18);
  s.rows.runs.push(harmRun);
  A.evaluateAuto(L, s);
  eq(s.stds[1], true, 'S1 std[1] ticked once a harmony run lands');
  A.setSong('row');
}

/* ---- Tug-of-war (1.3 / cpA): a hold must be OFF the drone, drone ON ---- */
group('holdOffDroneOk (Tug-of-War must sing a different note vs the drone)');
{
  // data: 1.3 and cpA carry offDrone; 1.1 and 1.2 do not
  const c13 = A.autoChecks(A.lessonById('1.3')).find((c) => c.kind === 'hold8');
  const cpa = A.autoChecks(A.lessonById('cpA')).find((c) => c.kind === 'hold8');
  const c11 = A.autoChecks(A.lessonById('1.1')).find((c) => c.kind === 'hold8');
  const c12 = A.autoChecks(A.lessonById('1.2')).find((c) => c.kind === 'hold8');
  const c23 = A.autoChecks(A.lessonById('2.3')).find((c) => c.kind === 'hold8');
  eq(c13.offDrone, true, '1.3 hold8 requires off-drone');
  eq(cpa.offDrone, true, 'cpA hold8 requires off-drone');
  eq(c23.offDrone, true, '2.3 (hold a locked third) requires off-drone');
  ok(!c11.offDrone, '1.1 (land the note) does NOT require off-drone');
  ok(!c12.offDrone, '1.2 (unison hold) does NOT require off-drone');
  // logic: drone on, target a 3rd/5th above the root → counts
  A.TS.root = 0; A.TS.droneOn = true; A.setTarget(4);   // major 3rd above the drone root
  ok(A.holdOffDroneOk(c13), 'drone on + a 3rd above the root → counts');
  A.setTarget(7);                                        // perfect 5th above
  ok(A.holdOffDroneOk(c13), 'drone on + a 5th above → counts');
  // the exact failure the user hit: holding the drone's OWN note
  A.setTarget(0);
  ok(!A.holdOffDroneOk(c13), "unison with the drone's own note → does NOT count");
  // drone off = no tug-of-war at all
  A.TS.droneOn = false; A.setTarget(4);
  ok(!A.holdOffDroneOk(c13), 'drone off → does NOT count even on a different note');
  // a check without the flag is unaffected either way
  A.TS.droneOn = false; A.setTarget(0);
  ok(A.holdOffDroneOk(c12), '1.2 unison hold still counts (flag absent)');
  A.TS.droneOn = false; A.TS.root = 0; A.setTarget(0);   // restore neutral
}

/* ---- 1.2 tightened: a unison hold must actually be unison vs a live drone ---- */
group('holdOnDroneOk (1.2 unison hold must match the drone)');
{
  const c12 = A.autoChecks(A.lessonById('1.2')).find((c) => c.kind === 'hold8');
  eq(c12.onDrone, true, '1.2 hold8 now requires unison-with-drone');
  A.TS.root = 0; A.TS.droneOn = true; A.setTarget(0);   // sing the drone's own note
  ok(A.holdOnDroneOk(c12), 'drone on + unison → counts');
  A.setTarget(4);                                        // a third above
  ok(!A.holdOnDroneOk(c12), 'drone on + a third (not unison) → does NOT count');
  A.setTarget(7);                                        // a fifth above
  ok(!A.holdOnDroneOk(c12), 'drone on + a fifth → does NOT count');
  A.TS.droneOn = false; A.setTarget(0);                  // drone off
  ok(!A.holdOnDroneOk(c12), 'drone off → unison hold does NOT count');
  ok(A.holdOnDroneOk({}), 'a check without onDrone → always ok');
  // the two guards are mutually exclusive: an offDrone lesson ignores onDrone and vice-versa
  const c13 = A.autoChecks(A.lessonById('1.3')).find((c) => c.kind === 'hold8');
  ok(A.holdOnDroneOk(c13), '1.3 (offDrone) is unaffected by the onDrone gate');
  A.TS.droneOn = false; A.TS.root = 0; A.setTarget(0);
}

/* ---- 1.1 tightened: the "verified by recording" std is no longer auto-ticked ---- */
group('1.1 recording-attestation std is manual, not auto-scored');
{
  const c11 = A.autoChecks(A.lessonById('1.1')).find((c) => c.kind === 'hold8');
  const l11 = A.lessonById('1.1');
  ok(!c11.stds.includes(2), '1.1 hold8 no longer auto-ticks std[2] (listen-to-recording)');
  eq(c11.stds.length, 2, '1.1 hold8 auto-ticks only stds[0,1]');
  eq(l11.stds.length, 3, '1.1 still HAS three standards — std[2] is ticked by hand');
  // integration: a passing hold ticks 0 and 1 but leaves 2 for the user
  const s = freshState('1.1');
  s.attempts = [{ pass: true }, { pass: true }, { pass: true }];
  A.evaluateAuto(l11, s);
  eq(s.stds[0], true, '1.1 std[0] auto-ticked');
  eq(s.stds[1], true, '1.1 std[1] auto-ticked');
  ok(!s.stds[2], '1.1 std[2] stays UNticked until the user attests to it');
}

/* ---- Deliberately-unscored lessons must STAY manual (CLAUDE.md design) ---- */
group('Manual-by-design lessons carry no auto-scoring (M4, 5.3, 5.4)');
{
  // Module 4 = real recordings; 5.3 = creative arrangement; 5.4 = sing with humans.
  // None can be faithfully machine-scored — guard against a stray auto-check landing here.
  ['4.1', '4.2', '4.3', 'cpD', '5.3', '5.4'].forEach((id) => {
    const l = A.lessonById(id);
    ok(l && !l.auto, id + ' has no auto block (manual by design)');
    ok(l && !l.tool, id + ' has no built-in tool panel');
    eq(A.autoChecks(l).length, 0, id + ' exposes zero auto-checks');
  });
  const m4 = A.MODULES.find((m) => m.n === 4);
  ok(!m4.lessons.some((l) => A.autoChecks(l).length > 0), 'Module 4 has no auto-checks of any kind');
}

/* ---- FLAT ordering: the 3.5 float module sits between 3 and 4 ---- */
group('FLAT lesson order (interlude 3.5 between M3 and M4)');
{
  const F = A.FLAT;
  ok(F.indexOf('cpC') < F.indexOf('S1'), 'M3 checkpoint precedes the first song lesson');
  ok(F.indexOf('S1') < F.indexOf('S2') && F.indexOf('S2') < F.indexOf('S3'), 'song lessons in order S1→S2→S3');
  ok(F.indexOf('S3') < F.indexOf('4.1'), 'song lessons precede Module 4');
  eq(A.statusOf(F[0]), 'available', 'first lesson is available from the start');
}

/* ---- Bridge-song melody fixtures ----------------------------------
   Pins the interlude-module melodies to transcriptions cross-verified
   against trusted references (abcnotation.com hymnal + noobnotes for
   Amazing Grace; abcnotation.com for Aura Lee, AABA structure confirmed).
   Both were flagged in CLAUDE.md as unverified first-draft data; a wrong
   melody silently fails correct singing, so pin the pitches here. Key of C
   (semitones from C4), one note per sung syllable, [melody,harmony,beats].
------------------------------------------------------------------- */
group('bridge-song melody data (grace / auralee verified vs reference)');
{
  const eqNotes = (got, want, msg) =>
    eq(JSON.stringify(got), JSON.stringify(want), msg);

  // Amazing Grace — New Britain, lines 1-2, key of C.
  // "A-ma-zing grace, how sweet the sound, that saved a wretch like me."
  eqNotes(A.SONGS.grace.notes, [
    [-5,-1,1],[0,4,2],[4,7,1],[4,7,2],[2,5,1],[0,4,2],[-3,0,1],[-5,-1,3],
    [-5,-1,1],[0,4,2],[4,7,1],[4,7,2],[2,5,1],[7,11,3],
  ], 'grace melody matches the verified New Britain transcription');

  // Aura Lee — Poulton, first two phrases, key of C.
  // "As the blackbird in the spring, 'neath the willow tree."
  eqNotes(A.SONGS.auralee.notes, [
    [-5,-1,1],[0,4,1],[-1,2,1],[0,4,1],[2,5,1],[-3,0,1],[2,5,2],
    [0,4,1],[-1,2,1],[-3,0,1],[-1,2,1],[0,4,4],
  ], 'auralee melody matches the verified Poulton transcription');

  // Invariant: harmony is the diatonic third above the melody in C major.
  const SCALE = [0, 2, 4, 5, 7, 9, 11];
  const thirdAbove = (mel) => {
    const pc = ((mel % 12) + 12) % 12, idx = SCALE.indexOf(pc);
    if (idx < 0) return null; // non-diatonic melody note — not expected here
    const ni = idx + 2;
    return SCALE[ni % 7] + (Math.floor(mel / 12) + Math.floor(ni / 7)) * 12;
  };
  for (const key of ['grace', 'auralee']) {
    ok(A.SONGS[key].notes.every(([mel, harm]) => thirdAbove(mel) === harm),
      key + ' harmony is a diatonic third above every melody note');
  }

  // Amazing Grace is pentatonic (C D E G A) — no F(5)/B(11) in the melody.
  ok(A.SONGS.grace.notes.every(([mel]) => {
    const pc = ((mel % 12) + 12) % 12; return pc !== 5 && pc !== 11;
  }), 'grace melody stays pentatonic (no F or B)');
}

/* ---- holdOff persistence: the tuner target drives the drone check ----
   Regression guard for the Tug-of-War fix. The live tuner scores against the
   note holdTargetSemi() = root + TS.holdOff. offDrone lessons default holdOff
   to a 3rd (so the tuner stops guiding the singer to unison), and the value
   must survive drone/root changes. Here we drive the real setTarget +
   holdOffDroneOk/holdOnDroneOk to prove the wiring. */
group('holdOff target drives the drone-relationship checks (Tug-of-War fix)');
{
  const savedRoot = A.TS.root, savedOff = A.TS.holdOff, savedDrone = A.TS.droneOn;
  A.TS.droneOn = true; // holdVsDroneCents is null unless the drone is on

  // offDrone default: hold a 3rd above the drone.
  A.TS.root = 0; A.TS.holdOff = 4; A.setTarget(A.holdTargetSemi());
  eq(A.holdTargetSemi(), 4, 'a 3rd target resolves to root+4');
  ok(A.holdOffDroneOk({ offDrone: true }), 'a held 3rd satisfies the offDrone check');
  ok(!A.holdOnDroneOk({ onDrone: true }), 'a held 3rd fails the onDrone (unison) check');

  // a 5th is also a valid off-drone hold.
  A.TS.holdOff = 7; A.setTarget(A.holdTargetSemi());
  ok(A.holdOffDroneOk({ offDrone: true }), 'a held 5th satisfies the offDrone check');

  // the target persists across a root change (setRoot re-aims via holdTargetSemi).
  A.TS.root = -5; A.setTarget(A.holdTargetSemi());
  eq(A.holdTargetSemi(), 2, 'holdOff survives a root change (still a 5th above)');
  ok(A.holdOffDroneOk({ offDrone: true }), 'still off-drone after the root moved');

  // unison (holdOff null → the root itself): the mirror case for 1.2.
  A.TS.root = 0; A.TS.holdOff = null; A.setTarget(A.holdTargetSemi());
  eq(A.holdTargetSemi(), 0, 'no second note → target is the root (unison)');
  ok(!A.holdOffDroneOk({ offDrone: true }), 'a unison hold no longer passes offDrone');
  ok(A.holdOnDroneOk({ onDrone: true }), 'a unison hold satisfies the onDrone check');

  A.TS.root = savedRoot; A.TS.holdOff = savedOff; A.TS.droneOn = savedDrone;
}

/* ---- Step drill: the tuner tracks the sung STEP, not the root ----
   Regression guard for the Steps Away (1.4) fix. armStep used to pin the tuner
   target to the root, so singing re/mi read as "sharp against unison". stepRetarget
   now aims pdTargetHz at the nearest allowed scale degree (default do/re/mi), so each
   landed step reads in tune. curId is null in the harness → curAllowed() = [0,2,4]. */
group('step drill retargets the tuner to the nearest step (Steps Away fix)');
{
  const savedRoot = A.TS.root;
  const near = (hz, semi, msg) => eq(Math.round(hz), Math.round(A.freq(semi)), msg);

  A.TS.root = 0;
  A.stepRetarget(A.freq(0));  near(A.getTgt(), 0, 'on do → target is the root (do)');
  A.stepRetarget(A.freq(2));  near(A.getTgt(), 2, 'on re → target moves to re (not the root)');
  A.stepRetarget(A.freq(4));  near(A.getTgt(), 4, 'on mi → target moves to mi');
  A.stepRetarget(A.freq(4.3)); near(A.getTgt(), 4, 'a slightly sharp mi still snaps to mi');
  A.stepRetarget(A.freq(1.1)); near(A.getTgt(), 2, 'between do and re, nearer re → snaps to re');

  A.TS.root = savedRoot;
}

/* ---- Free-mode tuner for moving-line lessons (rows / improv) ----
   Regression guard for the audit sweep. Song/harmony rows and improv are scored
   offline from a whole recorded run; a single fixed target would pin the needle to
   the root and read "sharp" for every non-tonic note. clearTarget() drops the tuner
   into free mode (pdTargetHz = 0 → centsToTarget returns null → paintTuner shows
   intonation vs the nearest note instead of a fixed target). */
group('clearTarget puts the tuner in free mode (moving-line lessons)');
{
  A.setTarget(4);
  ok(A.getTgt() > 0, 'setTarget arms a fixed target');
  ok(A.centsToTarget(A.freq(4)) !== null, 'with a target, cents are measured against it');
  A.clearTarget();
  eq(A.getTgt(), 0, 'clearTarget drops the fixed target (free mode)');
  eq(A.centsToTarget(A.freq(4)), null, 'free mode → no fixed-target cents (needle reads nearest note)');
}

/* ---- 2.5 Thirds in a Key: the diatonic third above each scale degree ----
   Module 2 used to drill only the major third up from "do", but the song harmonies
   are ~40–60% minor thirds. The in-key drill asks for the third above a random
   degree, staying in the major key. */
group('in-key thirds (2.5): diatonic third above each degree');
{
  const MAJOR = new Set([0, 2, 4, 5, 7, 9, 11]);
  eq(A.keyThirdAbove(0), 4, 'do → mi is a major 3rd');
  eq(A.keyThirdAbove(2), 3, 're → fa is a minor 3rd');
  eq(A.keyThirdAbove(4), 3, 'mi → sol is a minor 3rd');
  eq(A.keyThirdAbove(5), 4, 'fa → la is a major 3rd');
  eq(A.keyThirdAbove(7), 4, 'sol → ti is a major 3rd');
  eq(A.keyThirdAbove(9), 3, 'la → do is a minor 3rd');
  ok(A.KEY_DEGS.every((d) => MAJOR.has((d + A.keyThirdAbove(d)) % 12)),
    'every drilled third lands on a note of the key');
  ok(A.KEY_DEGS.some((d) => A.keyThirdAbove(d) === 3) && A.KEY_DEGS.some((d) => A.keyThirdAbove(d) === 4),
    'the drill mixes major and minor thirds');
  eq(A.checkMet({ kind: 'jumpN', interval: 'key3', need: 8 }, { jump: { key3: { bestPasses: 8 } } }), true,
    'in-key jumpN reads its own key3 score');
  eq(A.checkMet({ kind: 'jumpN', interval: 'key3', need: 8 }, { jump: { '4': { bestPasses: 10 } } }), false,
    'a major-third score cannot satisfy the in-key check');

  const L = A.lessonById('2.5'), F = A.FLAT;
  ok(!!L && L.tool === 'interval' && L.auto.checks.some((c) => c.inKey), '2.5 exists and carries the in-key drill');
  ok(F.indexOf('2.4') < F.indexOf('2.5') && F.indexOf('2.5') < F.indexOf('cpB'), '2.5 sits after 2.4, before cpB');
  const cpB = A.lessonById('cpB');
  ok(cpB.auto.checks.some((c) => c.inKey && (c.stds || []).includes(2)) && cpB.stds.length === 3,
    'cpB also tests in-key thirds (std 2), so testing out cannot skip the gap');
}

/* ---- Checkpoints: auto-scored ones pass without a recording; test-out ---- */
group('checkpoints: auto-pass without recording, test-out masters the module');
{
  ['cpA', 'cpB', 'cpC'].forEach((id) => ok(A.cpAutoCovers(A.lessonById(id)), id + ' is fully auto-scored → recording optional'));
  ['cpD', 'cpFinal'].forEach((id) => ok(!A.cpAutoCovers(A.lessonById(id)), id + ' still needs a recording (not machine-scorable)'));
  ok(A.canChallenge('cpB') && !A.canChallenge('2.2') && !A.canChallenge('cpD'),
    'only auto-scored checkpoints can be taken as a test-out');

  const saved = A.getS();
  A.setS({});
  eq(A.statusOf('cpB'), 'locked', 'fresh user: cpB is locked…');
  ok(A.canChallenge('cpB'), '…but can still be attempted as a test-out');
  eq(A.nextLessonId(), '1.1', 'fresh user: next lesson is 1.1');
  A.passCheckpoint('cpB');
  ok(A.moduleOf('cpB').lessons.every((l) => A.isMastered(l.id)), 'passing cpB masters every Module 2 lesson');
  ok(!A.isMastered('1.1'), 'a test-out does not touch other modules');
  eq(A.statusOf('3.1'), 'available', 'Module 3 unlocks after the test-out');
  eq(A.nextLessonId(), '3.1', 'next lesson jumps forward to 3.1, not back to Module 1');
  A.setS(saved);
}

/* ---- Today screen: one tap into the next lesson ---- */
group('Today screen and one-tap session start');
{
  const saved = A.getS();
  A.setS({});
  const h = A.renderToday();
  ok(h.includes('Land the Note') && h.includes("startSession('1.1')"), 'Today offers the next lesson with a one-tap start');
  ok(h.includes('range check'), 'with no voice profile, Today offers the range check');
  A.setS(saved);
  const drone = (id) => A.droneLesson(A.lessonById(id));
  ok(drone('1.2') && drone('1.3') && drone('1.4') && drone('2.3') && drone('cpA'), 'drone lessons auto-start the drone');
  ok(!drone('1.1') && !drone('2.2') && !drone('3.1') && !drone('2.5'), 'non-drone lessons start only the tuner');
}

/* ---- Progressive lock window (item 7) ----
   The lock lamp (and every hold scored from it) used one ±24¢ window everywhere —
   strict for lesson 1.1. It now widens in Module 1 and tightens through the course. */
group('progressive lock window: gentle in M1, standard at cpA, tight after');
{
  const T = A.LOCK_TIERS;
  eq(A.lockTierFor('1.1').grab, 35, '1.1 Land the Note: gentle ±35¢');
  eq(A.lockTierFor('1.3').grab, 35, '1.3 Tug-of-War: gentle ±35¢');
  eq(A.lockTierFor('cpA').grab, 30, 'cpA checkpoint: standard ±30¢');
  eq(A.lockTierFor('2.3').grab, 24, '2.3 The Lock: tight ±24¢');
  eq(A.lockTierFor('cpC').grab, 24, 'later checkpoints: tight ±24¢');
  ok(T.gentle.grab > T.standard.grab && T.standard.grab > T.tight.grab, 'the window narrows stage by stage');
  ok(Object.values(T).every((t) => t.keep > t.grab && t.drDrift > t.drLock),
    'every tier keeps its hysteresis and a gap between locked and drifted');
  ok(T.tight.grab === 24 && T.tight.keep === 34 && T.tight.drLock === 22 && T.tight.drDrift === 50,
    'tight tier = the old constants, so Module 2+ scoring is unchanged');
  const saved = A.getS();
  A.setS({});
  eq(A.lockWindow().name, 'gentle', 'outside a lesson, a beginner gets the gentle window');
  A.passCheckpoint('cpB');
  eq(A.lockWindow().name, 'tight', '…and the tight one once they are past Module 2');
  A.setS(saved);
}

/* ---- Daily review (item 6): mixed skills, weighted toward weak/stale ---- */
group('daily review: pool grows with mastery, plan leans on weak/stale skills');
{
  const saved = A.getS();
  A.setS({});
  eq(JSON.stringify(A.reviewPool()), '["unison"]', 'fresh user: review is landing the note (their current skill)');
  A.passCheckpoint('cpB');
  const pool = A.reviewPool();
  ok(['M3', 'P4', 'P5', 'key3'].every((id) => pool.includes(id)) && !pool.includes('m3'), 'after Module 2: thirds, 4th, 5th and in-key thirds are in the pool (no bare minor-3rd-from-root)');
  ok(!pool.includes('unison'), 'skills from un-mastered lessons stay out (unless current)');
  A.setS({ '1.1': { mastered: true }, '1.2': { mastered: true }, '1.3': { mastered: true } });
  eq(JSON.stringify(A.reviewPool()), '["unison","step"]', 'on 1.4, its new skill (step up) joins the mastered ones');
  A.setS(saved);

  ok(A.REVIEW_SKILLS.every((k) => k.inKey || typeof k.iv === 'number'), 'every review skill is runnable on the jump engine');

  const today = '2026-11-16';
  const strong = { hist: Array(10).fill(true), last: today };
  const weak = { hist: Array(10).fill(false), last: '2026-10-01' };
  ok(A.reviewWeight(weak, today) > A.reviewWeight(undefined, today) && A.reviewWeight(undefined, today) > A.reviewWeight(strong, today),
    'weight: weak+stale > never seen > strong+fresh');

  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const plan10 = A.planReview(['M3', 'P5', 'key3'], {}, today, 10, rnd);
  eq(plan10.length, 10, 'a review is 10 trials');
  ok(['M3', 'P5', 'key3'].every((id) => plan10.includes(id)), 'every skill in the pool comes up at least once');
  const exact = A.planReview(['M3', 'P5', 'P4', 'm3'], { M3: weak, P5: strong, P4: strong, m3: strong }, today, 4, rnd);
  eq(exact.slice().sort().join(), 'M3,P4,P5,m3', 'even a heavily weighted skill cannot crowd out the others: each appears once');
  const big = A.planReview(['M3', 'P5'], { M3: weak, P5: strong }, today, 400, rnd);
  const nWeak = big.filter((x) => x === 'M3').length;
  ok(nWeak > 300, 'the weak, stale skill dominates the draw (' + nWeak + '/400)');

  const stats = {};
  A.recordReview(stats, [{ skill: 'M3', pass: true }, { skill: 'M3', pass: false }, { skill: null, pass: true }], today);
  ok(stats.M3.hist.length === 2 && stats.M3.ok === 1 && stats.M3.last === today && Object.keys(stats).length === 1,
    'results update per-skill history and date; non-review trials are ignored');
  const s2 = { M3: { hist: Array(10).fill(true), n: 10, ok: 10 } };
  A.recordReview(s2, [{ skill: 'M3', pass: false }], today);
  ok(s2.M3.hist.length === 10 && s2.M3.hist[9] === false, 'history keeps only the last 10 attempts');
}

/* ---- Songs earlier (item 4): 1.5 First Song, 2.6 First Thirds in a Song ----
   Modules 1–2 used to be 11 drill-only lessons before any music. */
group('songs earlier: 1.5 sings the melody, 2.6 harmonizes the first phrase');
{
  const F = A.FLAT, L15 = A.lessonById('1.5'), L26 = A.lessonById('2.6');
  ok(F.indexOf('1.4') < F.indexOf('1.5') && F.indexOf('1.5') < F.indexOf('cpA'), '1.5 sits at the end of Module 1, before cpA');
  ok(F.indexOf('2.2') < F.indexOf('2.6') && F.indexOf('2.6') < F.indexOf('2.3'), '2.6 (first song thirds) ends Part 1: after Jump to It, before The Lock');
  const c15 = L15.auto.checks[0];
  ok(L15.tool === 'row' && L15.song === 'row' && c15.kind === 'rowRun' && c15.memory && c15.target === 'mel', '1.5 is a from-memory MELODY run');
  ok(L26.tool === 'row' && L26.song === 'row1' && L26.auto.checks.every((c) => c.kind === 'rowRun' && !c.memory), '2.6 is a harmony-over-melody run');
  eq(JSON.stringify(A.SONGS.row1.notes), JSON.stringify(A.SONGS.row.notes.slice(0, 10)), 'row1 = the first phrase of Row Your Boat');

  // the longest drill-only stretch before Module 3 (lessons without a song)
  let run = 0, longest = 0;
  F.slice(0, F.indexOf('3.1')).forEach((id) => { if (A.lessonById(id).tool === 'row') run = 0; else longest = Math.max(longest, ++run); });
  ok(longest <= 6, 'no more than 6 drill lessons in a row before Module 3 (was 11) — got ' + longest);

  // melody-from-memory scoring: right in any key; singing the harmony instead fails
  const wins = buildWins(A.SONGS.row.notes, 96);
  ok(A.classifyMemory(wins, makeSamples(wins, (w) => semiToHz(w.mel)), 'mel', 0.7).clean, 'singing the melody passes the 1.5 run');
  ok(A.classifyMemory(wins, makeSamples(wins, (w) => semiToHz(w.mel + 3)), 'mel', 0.7).clean, '…in any key (transposed up 3)');
  ok(!A.classifyMemory(wins, makeSamples(wins, (w) => semiToHz(w.harm)), 'mel', 0.7).clean, 'singing the harmony instead does not pass');
  ok(A.rowRunOk(c15, { clean: true, mem: true }) && !A.rowRunOk(c15, { clean: true, mem: false }), 'only a from-memory run counts for 1.5');
}

/* ---- Harmony below the melody (item 8) ----
   A third below, dropping to "sol" under "do"; per-song bfix hand fixes for
   singability. Must be a DIFFERENT line from the high part (scorers fold octaves). */
group('harmony below: rule, singability, and the scorers tell it apart');
{
  eq(JSON.stringify([0, 2, 4, 5, 7, 9, 11, 12].map(A.belowOf)), JSON.stringify([-5, -1, 0, 2, 4, 5, 7, 7]),
    'do→sol(4th), re→ti, mi→do, fa→re, sol→mi, la→fa, ti→sol (thirds below), high do→sol');
  ['row', 'row1', 'grace', 'auralee', 'lang'].forEach((k) => {
    const S = A.SONGS[k], b = A.belowLine(S), m = S.notes.map((n) => n[0]);
    const gaps = m.map((x, i) => x - b[i]), leaps = b.slice(1).map((x, i) => Math.abs(x - b[i]));
    ok(gaps.every((g) => g >= 3 && g <= 7), k + ': every below note is a 3rd, 4th or 5th under the melody');
    ok(leaps.every((l) => l <= 5 && l !== 6), k + ': below line moves by a 4th at most, never a tritone (max ' + Math.max(...leaps) + ')');
    const shared = S.notes.filter((n, i) => ((n[1] - b[i]) % 12 + 12) % 12 === 0).length;
    ok(shared / S.notes.length <= 0.1, k + ': below line is a different line from the high part, not an octave copy (' + shared + ' shared note' + (shared === 1 ? '' : 's') + ')');
    if (((m[m.length - 1] % 12) + 12) % 12 === 0) eq(((b[b.length - 1] % 12) + 12) % 12, 7, k + ': ends on sol under the final do');
  });
  eq(A.belowLine(A.SONGS.auralee)[4], -5, 'Aura Lee hand fix: G under re (not the B–F–B tritone)');

  const savedPart = A.TS.part; A.setSong('auralee');
  A.TS.part = 'below'; eq(A.harmOf(A.SONGS.auralee.notes[4], 4), -5, 'part = below → harmony notes come from the below line');
  A.TS.part = 'above'; eq(A.harmOf(A.SONGS.auralee.notes[4], 4), 5, 'part = above → the written high line');
  A.TS.part = savedPart; A.setSong('row');
  const sv = A.getS(); A.setS({}); A.setPart('below');
  ok(A.getS().__meta && A.getS().__meta.part === 'below', 'the chosen part is saved with your progress');
  A.setPart('above'); A.setS(sv); A.TS.part = savedPart;

  // windows as startRowRun builds them in below mode
  const notes = A.SONGS.grace.notes, bl = A.belowLine(A.SONGS.grace);
  const bw = buildWins(notes.map((n, i) => [n[0], bl[i], n[2]]), 84);
  ok(A.classifyHarmony(bw, makeSamples(bw, (w) => semiToHz(w.harm)), 0.62, 0.18).clean, 'singing the below line over the melody passes');
  const hiNotes = notes.map((n) => n[1]);
  ok(!A.classifyHarmony(bw, makeSamples(bw, (w, i) => semiToHz(hiNotes[i])), 0.62, 0.18).clean, 'singing the HIGH line in below mode does not pass');
  ok(!A.classifyHarmony(bw, makeSamples(bw, (w) => semiToHz(w.mel)), 0.62, 0.18).clean, 'falling onto the melody does not pass');
  ok(A.classifyMemory(bw, makeSamples(bw, (w) => semiToHz(w.harm)), 'harm', 0.7).clean, 'the below line can be sung from memory and scored');
  ok(!A.classifyMemory(bw, makeSamples(bw, (w, i) => semiToHz(hiNotes[i])), 'harm', 0.7).clean, '…and the high line from memory does not count as it');
}

/* ---- Practice days, live streak, Progress tab (v41) ----
   The streak used to count only mastering a lesson or finishing a review, and kept showing a
   run that had already ended. meta().days is now a dated history (backfilled once), every
   scored attempt marks the day, and curStreak() is 0 once a day has been missed. */
group('practice days: history, backfill, live streak, calendar');
{
  const saved = A.getS();
  const daysAgo = (n) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return A.dstr(d); };

  A.setS({});
  A.markDayActive(); A.markDayActive();
  eq(JSON.stringify(A.meta().days), JSON.stringify([A.todayStr()]), 'a practice day is recorded once, however many attempts');
  eq(A.curStreak(), 1, 'first day → streak 1');

  // backfill from an older install: a 3-day run ending yesterday + a dated hold attempt + a review date
  A.setS({ __meta: { streak: 3, best: 4, last: daysAgo(1), quick: 2, review: { M3: { hist: [true], last: daysAgo(20) } } },
           '1.2': { attempts: [{ t: new Date(daysAgo(9) + 'T12:00:00').getTime(), pass: true }] } });
  const back = A.meta().days;
  ok([daysAgo(1), daysAgo(2), daysAgo(3)].every((d) => back.includes(d)), 'backfill rebuilds the current streak run');
  ok(back.includes(daysAgo(9)) && back.includes(daysAgo(20)), 'backfill picks up dated hold attempts and review dates');
  ok(!back.includes(daysAgo(4)), 'backfill invents no days');
  eq(A.curStreak(), 3, 'a run ending yesterday still counts');

  A.setS({ __meta: { streak: 5, best: 5, last: daysAgo(4), quick: 0 } });
  eq(A.curStreak(), 0, 'a run that ended days ago shows 0, not the stale counter');
  A.markDayActive();
  eq(A.curStreak(), 1, 'practising again starts a new run');
  eq(A.meta().best, 5, 'best streak is kept');

  // calendar: 84 cells (12 weeks), counts only real practice days, nothing after today
  A.setS({ __meta: { streak: 0, best: 0, last: '', quick: 0, days: [daysAgo(0), daysAgo(3), daysAgo(200)] } });
  const cal = A.calendarHTML(A.meta());
  eq((cal.match(/class="cal-c[ "]/g) || []).length - 2, 84, 'calendar has 12 weeks × 7 days');
  ok(cal.includes('2 practice days in the last 12 weeks'), 'counts the 2 days inside the window, not the one 200 days ago');
  eq((cal.match(/cal-c on/g) || []).length - 1, 2, 'exactly the practised days are filled');
  ok(cal.includes(' now"'), 'today is marked');

  // review accuracy: empty state, then text values per skill
  A.setS({});
  eq(A.reviewAccHTML(), '', 'v72: only one sung skill so far, so no review card yet');
  ['1.1', '1.2', '1.3'].forEach((id) => { A.st(id).mastered = true; });
  ok(A.reviewAccHTML().includes('No reviews yet'), 'review accuracy has an empty state');
  A.setS({ __meta: { streak: 0, best: 0, last: '', quick: 1, review: { unison: { hist: [true, true, false], n: 3, ok: 2, last: A.todayStr() } } } });
  ok(/Same note.*2\/3.*today/.test(A.reviewAccHTML()), 'each skill shows landed/attempted as text and when it was last reviewed');

  A.setS(saved);
}

/* ---- Speaker leak check + drone volume (v42) ----
   On the phone speaker the drone leaks into the mic; at ~2.5–3.5× the voice level the tuner
   flips between voice and drone (the needle jitter). The leak check compares the mic level at
   a 3.15 kHz test beep before vs during the beep; the drone volume lowers the leak. */
group('speaker leak verdict and drone volume');
{
  ok(A.leakVerdict(-100, -40), 'speaker: the beep comes back 60 dB louder → leak');
  ok(A.leakVerdict(-95, -95 + A.LEAK_DB), 'a rise of exactly the threshold counts as a leak');
  ok(!A.leakVerdict(-100, -96), 'wired earphones: a few dB of noise is not a leak');
  ok(!A.leakVerdict(-Infinity, -Infinity), 'a silent mic (no data) is not a leak');
  ok(!A.leakVerdict(-Infinity, -120), 'a rise that stays near the noise floor is not a leak');
  ok(A.leakVerdict(-Infinity, -50), 'a loud beep over a silent baseline is a leak');

  const saved = A.getS(), savedVol = A.TS.droneVol;
  A.setS({});
  A.setDroneVol(40);
  eq(A.TS.droneVol, 0.4, 'the slider sets the drone volume');
  eq(A.getS().__meta.droneVol, 0.4, 'and saves it with your progress');
  eq(Math.round(A.droneGain(0.13) * 1000) / 1000, 0.052, 'drone voices scale by the volume');
  A.setDroneVol(5); eq(A.TS.droneVol, 0.2, 'the drone never goes below 20% (that is what Stop is for)');
  A.setDroneVol(150); eq(A.TS.droneVol, 1, 'and never above 100%');
  A.TS.droneVol = savedVol; A.setS(saved);
}

/* ---- Module 2 rebuilt (v43): recognise → echo → half-walk → jump; 5th / 4th / minor thirds ----
   The learner could not hear or imagine the third before singing it, and the minor 3rd and 4th were
   taught as bare jumps from the root. New order, new listening quiz, echo / half-walk / steady-root
   drill modes, anchor tunes; ids stay fixed (they are progress keys), numbers come from position. */
group('Module 2 rebuild: order, numbering, checks, carried-over progress');
{
  const M2 = A.MODULES.find((m) => m.n === 2).lessons.map((l) => l.id);
  eq(M2.join(' '), '2.1 2.hear 2.echo 2.half 2.2 2.6 2.3 2.4 2.4th 2.min 2.5 cpB', 'Part 1 builds the third step by step; Part 2 adds the other intervals');
  eq(A.lessonNo('2.hear'), '2.2', 'on-screen numbers follow position (Hear the Third shows as 2.2)');
  eq(A.lessonNo('2.2'), '2.5', '…and Jump to It, id 2.2, now shows as 2.5');
  eq(A.lessonNo('2.5'), '2.11', 'Thirds in a Key shows as 2.11');
  eq(A.lessonNo('1.5'), '1.5', 'Module 1 numbering is unchanged');
  eq(A.lessonNo('cpB'), 'cpB', 'checkpoints are not numbered as lessons');
  eq(A.lessonNo('S1'), 'S1', 'the songs interlude keeps its own labels');
  ok(A.lessonById('2.1').part && A.lessonById('2.4').part, 'Part 1 and Part 2 are labelled');

  // every jump drill is runnable: a numeric interval, or an in-key drill; storage keys unique per lesson
  const bad = [];
  A.MODULES.forEach((m) => m.lessons.forEach((l) => { const js = A.jumpChecks(l); const keys = js.map((c) => String(c.interval));
    if (new Set(keys).size !== keys.length) bad.push(l.id + ' duplicate keys');
    js.forEach((c) => { const iv = c.iv != null ? c.iv : (typeof c.interval === 'number' ? c.interval : null); if (!c.inKey && typeof iv !== 'number') bad.push(l.id + ' ' + c.interval); }); }));
  eq(bad.join(', '), '', 'every jump drill has semitones or is in-key, with unique storage keys');

  // gentler ladder: echo and half-walk keep the root steady; random roots only in Jump to It
  const cue = (id) => A.jumpChecks(A.lessonById(id)).map((c) => (c.cue || 'root') + (c.steady ? '/steady' : ''));
  eq(cue('2.echo').join(), 'echo/steady', 'Echo the Third: echo cue, same root all session');
  eq(cue('2.half').join(), 'half/steady', 'Half a Walk: hear do–re, sing mi, same root');
  eq(cue('2.2').join(), 'root/steady,root', 'Jump to It: steady root first, then random roots');
  eq(A.lessonById('2.min').auto.checks.map((c) => c.degs.join('-')).join(), '2-4-9,2-4-9', 'minor thirds are drilled above re, mi and la — inside the key');
  ok(!A.MODULES.some((m) => m.lessons.some((l) => A.jumpChecks(l).some((c) => c.interval === 3))), 'no bare “minor 3rd up from the root” drill anywhere');

  // the listening lesson needs no mic; the others do
  ok(!A.micLesson(A.lessonById('2.hear')) && A.micLesson(A.lessonById('2.echo')) && A.micLesson(A.lessonById('2.3')), 'Hear the Third is listening-only (no tuner, no mic prompt)');
  eq(A.checkMet({ kind: 'intervalQuiz', need: 8 }, { iq: { bestCorrect: 8 } }), true, 'listening quiz passes at 8/10');
  { let seed = 3; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const decks = Array.from({ length: 50 }, () => A.iqDeck([2, 4, 7], 4, 10, rnd));
    ok(decks.every((d) => d.length === 10 && d.filter((v) => v === 4).length === 5), 'every quiz plays the 3rd in half its rounds');
    ok(decks.every((d) => d.includes(2) && d.includes(7)), '…and the step and the 5th at least once each'); }
  eq(A.checkMet({ kind: 'intervalQuiz', need: 8 }, { iq: { bestCorrect: 7 } }), false, '…not at 7/10');

  // progress earned in the old “Other Intervals” lesson still counts
  const fifthJump = A.lessonById('2.4').auto.checks.find((c) => c.interval === 7), fourthJump = A.lessonById('2.4th').auto.checks.find((c) => c.interval === 5);
  ok(A.checkMet(fifthJump, { jump: { '7': { bestPasses: 7 } } }), 'an old 7/10 on the 5th still passes The 5th jump standard');
  ok(A.checkMet(fourthJump, { jump: { '5': { bestPasses: 7 } } }), 'an old 7/10 on the 4th carries over to The 4th');
  ok(['4', '7', '5', 'm3'].every((k) => A.ANCHORS[k] && A.ANCHORS[k].notes.length >= 2), 'every interval has an anchor tune');
  eq(A.ANCHORS[5].notes[1][0] - A.ANCHORS[5].notes[0][0], 5, 'the 4th anchor opens with a 4th (“Here comes”)');
  eq(A.ANCHORS.m3.notes[0][0] - A.ANCHORS.m3.notes[1][0], 3, 'the minor-3rd anchor opens sol→mi, a minor 3rd down');
}

/* ================================================================ */
/*  v44 — INTERVAL EAR TEST (streak mode)                            */
/* ================================================================ */
console.log('\n▸ Interval ear test: random roots, sudden-death streaks');
{
  let seed = 11; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (const lv of [1, 2, 3]) {
    const ch = A.ET_LEVELS[lv].choices; let prev = 99, moved = true, inRange = true, seen = new Set();
    for (let i = 0; i < 400; i++) { const p = A.etPick(ch, prev, rnd); if (p.root === prev) moved = false; if (p.root < -12 || p.root + p.iv > 12) inRange = false; if (!ch.includes(p.iv)) inRange = false; seen.add(p.iv); prev = p.root; }
    ok(moved, 'Level ' + lv + ': the root moves every round');
    ok(inRange, 'Level ' + lv + ': both notes stay within C3–C5 and the interval is one of the level\'s choices');
    eq(seen.size, ch.length, 'Level ' + lv + ': every choice comes up');
  }
  eq(A.ET_LEVELS[1].choices.join(), '2,4,7', 'Level 1 is the Hear the Third set (step, 3rd, 5th)');
  ok(A.ET_LEVELS[3].choices.length > A.ET_LEVELS[2].choices.length && A.ET_LEVELS[2].choices.length > A.ET_LEVELS[1].choices.length, 'each level adds choices');
  ok(A.ET_LEVELS[3].choices.every((v) => A.IQ_SHORT[v] && A.IQ_NAMES[v]), 'every choice has an answer label and a name');
  eq(A.etKey(2, true), '2t', 'together mode keeps its own best');
  const st = { best: {}, runs: [] };
  let r = A.etRecord(st, '1', 4, '2026-11-22'); ok(r.newBest && st.best['1'] === 4, 'first run sets the best');
  r = A.etRecord(st, '1', 2, '2026-11-22'); ok(!r.newBest && st.best['1'] === 4 && r.best === 4, 'a shorter run keeps the best');
  r = A.etRecord(st, '1', 4, '2026-11-22'); ok(!r.newBest, 'equalling the best is not a new best');
  r = A.etRecord(st, '1t', 1, '2026-11-22'); ok(r.newBest && st.best['1'] === 4 && st.best['1t'] === 1, 'modes keep separate bests');
  r = A.etRecord(st, '1', 0, '2026-11-22'); ok(!r.newBest && st.best['1'] === 4, 'a zero run is logged, best unchanged');
  eq(st.runs.length, 5, 'every finished run is logged');
  for (let i = 0; i < 300; i++) A.etRecord(st, '2', i % 7, 'x');
  eq(st.runs.length, 200, 'run log is capped at 200');
}

/* ================================================================ */
/*  v45 — SCALE-DEGREE DRILL                                         */
/* ================================================================ */
console.log('\n▸ Scale-degree drill: key from a cadence, name the degree, resolve to do');
{
  let seed = 5; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  let prev = 99, moved = true, inRange = true; const seen = new Set();
  for (let i = 0; i < 400; i++) { const k = A.dgPickKey(prev, rnd); if (k === prev) moved = false; if (k < -7 || k > 4) inRange = false; seen.add(k); prev = k; }
  ok(moved, 'a new key is never the same as the last one');
  ok(inRange, 'keys stay between F3 and E4, so every note sits in a comfortable range');
  eq(seen.size, 12, 'all twelve keys come up');
  const MAJOR = [0, 2, 4, 5, 7, 9, 11];
  eq(A.DG_LEVELS[1].choices.join(), '0,4,7', 'Level 1 is do, mi, sol');
  ok(A.DG_LEVELS[3].choices.join() === MAJOR.join(), 'Level 3 is the whole major scale');
  ok([1, 2, 3].every((l) => A.DG_LEVELS[l].choices.every((v) => MAJOR.includes(v) && A.DEGN[v] && A.DG_NUM[v])), 'every choice is in the key and has a name and a number');
  ok(A.DG_LEVELS[2].choices.every((v) => A.DG_LEVELS[3].choices.includes(v)) && A.DG_LEVELS[1].choices.every((v) => A.DG_LEVELS[2].choices.includes(v)), 'each level keeps the previous level\'s notes');
  const homes = MAJOR.map((d) => A.dgResolve(d));
  ok(homes.every((p, i) => p[0] === MAJOR[i]), 'each resolution starts on the note just heard');
  ok(homes.every((p) => p[p.length - 1] === 0 || p[p.length - 1] === 12), '…and ends on do');
  ok(homes.every((p) => p.every((v, i) => i === 0 || (Math.abs(v - p[i - 1]) <= 2 && MAJOR.includes(v % 12)))), '…moving by scale step, inside the key');
  ok(homes.every((p) => p.length <= 4), '…in at most three steps (the nearest do)');
  const card = A.streakProgHTML({ best: { '2': 7, '2k': 3 }, runs: [{ k: '2', n: 7 }, { k: '2k', n: 3 }] }, A.DG_LEVELS, 'k', 'Scale degrees', 'openDegTest', 'Go');
  ok(card.includes('2 runs') && card.includes('>7<') && card.includes('Level 2 · hard') && !card.includes('Level 1 · hard'), 'Progress card: bests per level, the harder mode only once tried');
}

/* ================================================================ */
/*  v46 — THINK-FIRST GAP                                            */
/* ================================================================ */
console.log('\n▸ Think first: a silent gap between the cue and singing');
{
  eq([0, 2, 4, 3, -1, '2', undefined].map(A.thinkOf).join(), '0,2,4,0,0,0,0', 'only Off, 2 s and 4 s are valid gaps');
  A.setThink(0); eq(A.thinkSecs(), 0, 'gap is off by default / when set off');
  const fresh = () => A.setJd({ tgt: 4, root: 0, iv: 4 });
  const hum = (n, hz) => { for (let i = 0; i < n; i++) A.feedJump(hz, true); };
  fresh(); A.afterCue(); eq(A.getJd().state, 'listen', 'gap off: the cue goes straight to listening');
  A.setThink(2); eq(A.thinkSecs(), 2, 'gap set to 2 s'); eq(A.meta().think, 2, '…and saved in meta');
  fresh(); A.afterCue(); eq(A.getJd().state, 'think', 'gap on: the cue hands over to the silent think gap');
  hum(12, A.freq(4)); eq(A.getJd().results.length, 0, 'singing in the gap is never scored as the answer');
  eq(A.getJd().early, 12, '…but it is counted');
  A.beginListen(); eq(A.getJd().state, 'listen', 'after the tick, listening opens');
  hum(12, A.freq(4)); const r = A.getJd().results[0];
  ok(r && r.pass && r.early === true, 'a clean answer still passes, flagged as hummed in the gap');
  fresh(); A.afterCue(); hum(4, A.freq(4)); A.beginListen(); hum(12, A.freq(4));
  ok(A.getJd().results[0].early === false, 'a few stray frames in the gap are not flagged');
  fresh(); A.afterCue(); A.beginListen(); hum(12, A.freq(4)); A.beginListen(); eq(A.getJd().early, 0, 'humming while listening never counts as early');
  A.setJd({ tgt: 4, root: 0, iv: 4, review: true }); A.afterCue(); eq(A.getJd().state, 'listen', 'the daily review skips the gap');
  A.setJd({ tgt: 4, root: 0, iv: 4, active: false }); A.afterCue(); eq(A.getJd().state, 'idle', 'a stopped drill ignores a late cue timer');
  A.setThink(0);
}

/* ================================================================ */
/*  v47 — PICK IT OUT (voice extraction)                             */
/* ================================================================ */
console.log('\n▸ Pick it out: two notes together, sing each one');
{
  let seed = 9; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (const lv of [1, 2, 3]) {
    const ch = A.VX_LEVELS[lv].choices; let prev = 99, moved = true, inRange = true; const seen = new Set();
    for (let i = 0; i < 400; i++) { const p = A.vxPick(ch, prev, -9, 5, rnd); if (p.low === prev) moved = false; if (p.low < -9 || p.low + p.iv > 5 || !ch.includes(p.iv)) inRange = false; seen.add(p.iv); prev = p.low; }
    ok(moved && inRange && seen.size === ch.length, 'Level ' + lv + ': the pair moves every round, both notes in range, every interval comes up');
  }
  ok([1, 2, 3].every((l) => A.VX_LEVELS[l].choices.every((v) => v % 12 >= 3 && v % 12 <= 9)), 'no octave or step pairs: the two notes are always ≥3 semitones apart in pitch class');
  ok(A.VX_LEVELS[1].choices.every((v) => A.VX_LEVELS[2].choices.includes(v)) && A.VX_LEVELS[2].choices.every((v) => A.VX_LEVELS[3].choices.includes(v)), 'each level keeps the previous level\'s pairs');
  const at = (semi, n, c) => Array(n || 10).fill(A.freq(semi) * Math.pow(2, (c || 0) / 1200));
  let r = A.vxJudge(at(0), 0, 4); ok(r.ok && r.which === 'target', 'singing the asked note passes');
  r = A.vxJudge(at(-12), 0, 4); ok(r.ok, '…in another octave too (a low voice can take the high note down)');
  r = A.vxJudge(at(0, 10, 40), 0, 4); ok(r.ok, '…within 50 cents');
  r = A.vxJudge(at(0, 10, 70), 0, 4); ok(!r.ok && r.which === 'off', '70 cents off is a miss');
  r = A.vxJudge(at(4), 0, 4); ok(!r.ok && r.which === 'other', 'singing the OTHER note is named as such');
  r = A.vxJudge(at(16), 0, 4); eq(r.which, 'other', '…even an octave away');
  r = A.vxJudge(at(2), 0, 4); eq(r.which, 'off', 'a note between the two is just off');
  eq(A.vxJudge(at(0, 4), 0, 4).which, 'none', 'too few frames is no attempt');
  ok(A.vxJudge([A.freq(4), A.freq(4), A.freq(4), A.freq(4)].concat(at(0, 6)), 0, 4).ok, 'judged on the settled tail, not the scoop in');
  eq(A.vxRange().join(), '-9,5', 'default range without a profile');
  const zero = A.streakProgHTML({ best: {}, runs: [{ k: '1', n: 0 }] }, A.VX_LEVELS, 'm', 'Pick it out', 'openVoiceX', 'Go');
  ok(zero.includes('skl-v">0<') && zero.includes('skl-v">—<'), 'Progress card: a level with only zero runs shows 0, an untried level shows —');
}

/* ================================================================ */
/*  v72 — PRACTICE TAB: EXTRAS (was the v48 ear routine)              */
/* ================================================================ */
console.log('\n▸ Practice: extras sorted by what fits now, no second plan');
{
  const saved = A.getS(); A.setS({});
  const masterUpTo = (stop) => { for (const id of A.FLAT) { if (id === stop) break; A.st(id).mastered = true; } };
  const names = (now) => A.practiceDrills().filter((d) => !!d.now === now).map((d) => d.t).join();
  eq(A.rtSingId(), null, 'brand new: the singing step waits (Echo the Third still locked)');
  ok(A.routineHTML().includes('Opens at Echo the Third'), '…and says where it opens');
  eq(names(true), 'Listen on the go,Scale degrees', 'step 1: the walk and scale degrees fit now');
  eq(names(false), 'Jump to It,Pick it out,Interval ear test,Chord changes', '…the rest is Later');
  let h = A.renderRoom();
  ok(h.indexOf('Good for you now') < h.indexOf('>Later<') && h.includes('Best after step 2') && h.includes('openVoiceX()'), 'Later drills say when, and can still be opened');
  ok(!/in this order|30–40|Only 10 minutes|daily review|openQuick/i.test(h) && h.includes('Today is your plan'), 'no competing plan, and no review with one skill');
  ok(['Quick Recorder', 'Sound tools', "go('ref')"].every((t) => h.includes(t)) && !/undefined|''/.test(h.replace(/=''/g, '')), 'tools, recorder and Reference are all still there');
  A.setSkill('follow', true); ok(!names(true).includes('Pick it out'), 'step 1 passed: Pick it out still waits');
  A.setSkill('find', true); ok(names(true).includes('Pick it out') && !names(true).includes('Interval'), 'step 2 passed: Pick it out moves up');
  A.getS().__chk = { runs: [0, 0].map((l) => ({ l, n: 16, z: {} })) }; ok(names(true).includes('Interval') && !names(true).includes('Chord'), 'step 3: the interval test');
  A.getS().__chk.runs.push({ l: 1, n: 16, z: {} }, { l: 1, n: 16, z: {} }); ok(names(true).includes('Chord changes'), 'step 4: chord changes');
  masterUpTo('1.2'); ok(!A.reviewReady(), 'one lesson done: still one skill, no review');
  masterUpTo('1.4'); ok(A.reviewReady() && names(true).endsWith('Mixed review') && A.renderRoom().includes('openQuick()'), 'two skills to mix: the review appears');
  masterUpTo('2.echo'); eq(A.rtSingId(), '2.echo', 'at Echo the Third: the singing row opens it'); ok(names(true).includes('Echo the Third'), '…and moves to now');
  masterUpTo('2.half'); eq(A.rtSingId(), '2.half', 'at Half a Walk: it opens that');
  masterUpTo('2.2'); eq(A.rtSingId(), '2.2', 'at Jump to It: it opens Jump to It');
  masterUpTo('2.3'); eq(A.rtSingId(), '2.2', 'past it: still Jump to It');
  ok(!A.renderRoom().includes('>Later<'), 'everything unlocked: no empty Later card');
  A.setS({}); ok(A.renderPath().includes('Your singing lessons. Today’s Voice step opens the next one'), 'Path says what it is for');
  A.planTick('ears'); const v = A.todoItems(A.plan(), A.todayStr())[1].sub;
  eq(v, 'Next lesson on your Path · 1.1', 'the Voice step says where it comes from'); ok(A.renderToday().includes('>' + v + '<'), '…in the same words on Today');
  ok(A.FLAT.every((id) => A.voiceSub(id).length <= 80), 'every version fits the Today app’s 80 characters');
  const M1 = {}; eq(A.rtThinkDefault(M1), 2, 'first visit turns Think first on at 2 s');
  const M2 = { think: 0 }; eq(A.rtThinkDefault(M2), 0, '…but a chosen Off stays Off');
  A.setS(saved);
}

/* ================================================================ */
/*  v49 — SCALE DEGREES: START LEVEL, LEARN MODE, GUIDE              */
/* ================================================================ */
console.log('\n▸ Scale degrees: do-or-sol start, learn mode, on-screen guide');
{
  eq(A.DG_LEVELS[0].choices.join(), '0,7', 'Start level is do or sol');
  ok(A.DG_LEVELS[0].choices.every((v) => A.DG_LEVELS[1].choices.includes(v)), 'Level 1 keeps both Start notes');
  eq(A.dgReady([]), false, 'no sessions: not ready');
  eq(A.dgReady([{ n: 9 }]), false, 'one good session is not enough');
  eq(A.dgReady([{ n: 9 }, { n: 8 }]), true, 'two sessions at 8+: ready to move up');
  eq(A.dgReady([{ n: 10 }, { n: 7 }]), false, 'the last two must both be 8+');
  eq(A.dgReady([{ n: 3 }, { n: 8 }, { n: 8 }]), true, 'only the last two count');
  const saved = A.getS();
  A.setS({ __deg: { best: { '1': 3 }, runs: [{ d: 'x', k: '1', n: 3 }] } });
  const E = A.degStore(); ok(E.learn && E.learn.runs.length === 0 && E.best['1'] === 3, 'older saved data gains a learn log, streak bests kept');
  A.etRecord(E.learn, '0', 6, 'a'); A.etRecord(E.learn, '0', 9, 'b');
  const card = A.earProgHTML();
  ok(card.includes('Start') && !card.includes('learn · last 9/10') && A.degStore().learn.runs.length === 2, 'v71: Learn sessions are saved but no longer shown as scores');
  const hist = A.etHistoryHTML(E.learn, '0', 9, 'Learn · Start', 10);
  ok(/height:60%/.test(hist) && /height:90%/.test(hist), 'learn chart is scaled out of 10, not to the best');
  A.setS(saved);
  const g = A.dgGuideHTML(true);
  ok(g.includes(' open') && !A.dgGuideHTML(false).includes(' open>'), 'guide opens by itself only for a first-timer');
  eq([0, 1, 3, 6, 8, 10, -4, -5].map(A.keyName).join(), 'C,D♭,E♭,F♯,A♭,B♭,A♭,G', 'keys are named the way singers write them (A♭, not G#)');
  ok(['Four chords', 'One note', 'Sing the note back', 'walks home', 'Key + note', 'Learn', 'Streak'].every((t) => g.includes(t)), 'guide covers what plays, what to do, the buttons and both modes');
}

/* ================================================================ */
/*  v50 — TODAY AS A DAILY PLAN                                      */
/* ================================================================ */
console.log('\n▸ Today: 10-minute plan, weekly goal, forgiving messages, ear ladder');
{
  eq(A.planSteps(10).join(), 'ears,voice', '10 minutes = ears + voice');
  eq(A.planSteps(15).join(), 'ears,voice,harm', '15 minutes adds Pick it out');
  ok(['2026-11-23', '2026-11-26', '2026-11-29', '2026-03-01'].every((k) => { const w = A.weekStartOf(k), d = A.pdate(w); return d.getDay() === 1 && k >= w && k <= A.addDays(w, 6); }), 'weeks start on Monday and contain the day');
  eq(A.addDays('2026-02-27', 2), '2026-03-01', 'date arithmetic crosses month ends');
  ok(A.dayComplete({ s: ['ears', 'voice'], n: 2 }) && !A.dayComplete({ s: ['ears'], n: 2 }), 'a 10-minute day needs both steps');
  ok(!A.dayComplete({ s: ['ears', 'harm'], n: 2 }), 'Pick it out cannot stand in for the voice step');
  ok(!A.dayComplete({ s: ['ears', 'voice'], n: 3 }) && A.dayComplete({ s: ['ears', 'voice', 'harm'], n: 3 }), 'a 15-minute day needs all three');
  const MON = '2026-11-23', full = { s: ['ears', 'voice'], n: 2 };
  const mk = (o) => Object.assign({ mins: 10, goal: 4, since: '2026-10-01', snooze: '', done: {} }, o);
  // week counting
  let P = mk({ done: { [MON]: full, [A.addDays(MON, 1)]: { s: ['ears'], n: 2 } } });
  let w = A.weekInfo(P, MON, A.addDays(MON, 2));
  eq(JSON.stringify([w.complete, w.full]), '[2,1]', 'v60: an ears-only day counts toward the goal; full-plan days tracked separately');
  eq(w.days.map((d) => d.st).join(), 'done,done,none,fut,fut,fut,fut', 'day states: ears-only shows as done, today (none yet), future');
  P = mk({ done: { [MON]: { s: ['voice'], n: 2 } } }); w = A.weekInfo(P, MON, A.addDays(MON, 2));
  eq(JSON.stringify([w.complete, w.days[0].st]), '[0,"part"]', 'voice without ears is a part day');
  // ears-only nudge, silent until 3 practice days in a row were ears only
  const eo = { s: ['ears'], n: 2 }, D5 = A.addDays(MON, 4);
  eq(A.earsOnlyRun(mk({ done: { [MON]: eo, [A.addDays(MON, 2)]: eo, [A.addDays(MON, 3)]: eo } }), D5), 3, 'three ears-only practice days, gaps skipped');
  eq(A.earsOnlyRun(mk({ done: { [MON]: eo, [A.addDays(MON, 1)]: full, [A.addDays(MON, 3)]: eo } }), D5), 1, 'a full day ends the run');
  eq(A.earsOnlyRun(mk({ done: { [A.addDays(MON, 3)]: { s: ['ears', 'voice'], n: 3 } } }), D5), 0, 'ears + voice on a 15-minute day is not ears only');
  const nudgeP = mk({ done: { [MON]: eo, [A.addDays(MON, 1)]: eo, [A.addDays(MON, 2)]: eo } });
  ok(/ears are ahead/.test(A.planStatus(nudgeP, [MON, A.addDays(MON, 1), A.addDays(MON, 2)], A.addDays(MON, 3)).msg), 'after 3 ears-only days the plan asks for the Voice lesson');
  ok(!/ears are ahead/.test(A.planStatus(mk({ done: { [MON]: eo, [A.addDays(MON, 1)]: eo } }), [MON, A.addDays(MON, 1)], A.addDays(MON, 2)).msg), 'two ears-only days stay silent');
  eq(A.planOffer(mk({ done: (() => { const o = {}; ['2026-11-09', '2026-11-16'].forEach((ws) => [0, 1, 2, 3].forEach((i) => { o[A.addDays(ws, i)] = eo; })); return o; })() }), MON), null, 'ears-only weeks do not offer 15 minutes');
  eq(w.left, 5, 'days left include today');
  // forgiving messages
  const T = A.addDays(MON, 3); // Thursday
  eq(A.planStatus(mk({}), [], T).msg.startsWith('Start small'), true, 'first day: start small');
  eq(A.planStatus(mk({ done: { [T]: full } }), [T], T).title, 'Done for today', 'plan done: "Done for today"');
  ok(/Welcome back/.test(A.planStatus(mk({}), [A.addDays(T, -3)], T).msg), 'after two missed days: welcome back, no catching up');
  ok(!/Welcome back/.test(A.planStatus(mk({}), [A.addDays(T, -2)], T).msg), 'one missed day is just a normal day');
  ok(/out of reach/.test(A.planStatus(mk({ goal: 5 }), [A.addDays(T, -1)], T).msg), 'goal out of reach: says so kindly, Monday is fresh');
  const metP = mk({ done: { [MON]: full, [A.addDays(MON, 1)]: full, [A.addDays(MON, 2)]: full, [A.addDays(MON, 3)]: full } });
  ok(/bonus/.test(A.planStatus(metP, [A.addDays(T, 0)], A.addDays(MON, 4)).msg), 'goal met: anything more is a bonus');
  ok(['Start small', 'Welcome back', 'out of reach', 'bonus', 'to go'].length && ![mk({}), metP].some((p) => /fail|lost|broke|missed/i.test(A.planStatus(p, [A.addDays(T, -5)], T).msg)), 'no scolding words');
  // growing and stepping back
  const weeks = (wsList, days) => { const d = {}; wsList.forEach((ws) => days.forEach((i) => { d[A.addDays(ws, i)] = full; })); return d; };
  const W1 = A.addDays(MON, -7), W2 = A.addDays(MON, -14);
  eq(A.planOffer(mk({ done: weeks([W1, W2], [0, 1, 2, 3]) }), MON), 'up', 'two full weeks at goal on 10 → offer 15');
  eq(A.planOffer(mk({ done: weeks([W1], [0, 1, 2, 3]) }), MON), null, 'one good week is not enough');
  eq(A.planOffer(mk({ since: A.addDays(MON, -10), done: weeks([W1, W2], [0, 1, 2, 3]) }), MON), null, 'needs two full weeks of history');
  eq(A.planOffer(mk({ snooze: MON, done: weeks([W1, W2], [0, 1, 2, 3]) }), MON), null, '"Not yet" hides the offer for the week');
  eq(A.planOffer(mk({ mins: 15, done: weeks([W1, W2], [0]) }), MON), 'down', 'two missed weeks on 15 → offer 10');
  eq(A.planOffer(mk({ mins: 10, done: {} }), MON), null, 'missing weeks on 10 never nags');
  // ear ladder
  ok(A.levelPassed([{ n: 8 }, { n: 9 }, { n: 3 }]) && !A.levelPassed([{ n: 8 }, { n: 7 }, { n: 8 }]), 'a level passes on two 8+ sessions in a row, and stays passed');
  const L = { runs: [{ k: '0', n: 8 }, { k: '0', n: 10 }, { k: '1', n: 6 }, { k: '1', n: 8 }] };
  const E = A.earLadder(L);
  eq(E.passed.join(), 'true,false,false,false', 'Start passed in one key, Level 1 not yet');
  eq(E.level, 1, 'current rung is Level 1'); 
  // the page
  const saved = A.getS(); A.setS({});
  let h = A.renderToday();
  ok(h.includes('Your 10 minutes') && h.includes('Walk · Listen on the go') && h.includes('Or at home') && h.includes('Ears · Scale degrees') && h.includes('Voice · Land the Note') && !h.includes('Pick it out'), 'Today: the walk, or ears + voice at home');
  ok(h.includes('This week') && h.includes('Your ear') && !/day streak/.test(h), 'weekly goal and ear ladder shown; no streak badge');
  A.plan().mins = 15; h = A.renderToday(); ok(h.includes('Inside harmony · Pick it out'), '15 minutes shows the third step');
  A.plan().mins = 10; A.planTick('ears'); A.planTick('voice'); h = A.renderToday(); ok(h.includes('Done for today'), 'both steps ticked: done for today');
  A.setS(saved);
}

/* ================================================================ */
/*  v52 — MONTHLY CHECK-IN                                           */
/* ================================================================ */
console.log('\n▸ Monthly check-in: same line, same key, every 4 weeks');
{
  const notes = A.SONGS.row1.notes;
  eq(notes.length, 10, 'the check-in line is Row Your Boat’s first phrase (10 notes)');
  const lowest = Math.min(...notes.map((n) => n[1])), highest = Math.max(...notes.map((n) => n[1]));
  const fits = (p) => { const k = A.benchKey(p); return k + lowest + 60 >= p.low + 2 && k + highest + 60 <= p.high - 2; };
  ok([{ low: 45, high: 64 }, { low: 48, high: 67 }, { low: 53, high: 74 }, { low: 41, high: 62 }, { low: 55, high: 66 }].every(fits), 'the key puts the whole harmony line inside the voice, 2 semitones from each edge');
  eq(A.benchKey(null), -2, 'no range check yet: a middle key (B♭)');
  eq(A.benchDue([], '2026-11-23').due, true, 'no take yet: due');
  eq(A.benchDue([{ d: '2026-11-01' }], '2026-11-28').due, false, '27 days later: not yet');
  eq(A.benchDue([{ d: '2026-11-01' }], '2026-11-29').due, true, '28 days later: due');
  eq(A.benchDue([{ d: '2026-11-01' }], '2026-11-10').next, '2026-11-29', 'next due date is 4 weeks after the last take');
  eq(A.benchCompare([{ pct: 30 }]), null, 'one take: nothing to compare');
  const c = A.benchCompare([{ pct: 30, d: 'a' }, { pct: 45, d: 'b' }, { pct: 70, d: 'c' }]); ok(c.first.pct === 30 && c.last.pct === 70 && c.delta === 40, 'compare first vs latest');
  const beat = 60 / A.BM_BPM, w = A.benchWindows(notes, -2, 10, beat);
  ok(w.every((x, i) => x.harm === notes[i][1] - 2 && x.mel === notes[i][0] - 2), 'windows: the HIGH part over the tune, in the take’s key');
  A.setPart('below'); ok(A.benchWindows(notes, -2, 10, beat).every((x, i) => x.harm === notes[i][1] - 2), 'the check-in stays on the HIGH part even when the ▲/▼ switch is on the low part'); A.setPart('above');
  ok(Math.abs(w[w.length - 1].end - (10 + notes.reduce((a, n) => a + n[2], 0) * beat)) < 1e-9, 'windows run the length of the phrase at 84 bpm');
  const hz = (semi) => 261.626 * Math.pow(2, semi / 12);
  const sing = (pick) => { const out = []; w.forEach((x) => { for (let t = x.start + 0.18; t < x.end - 0.04; t += 0.05) out.push({ t: t, hz: hz(pick(x)) }); }); return out; };
  eq(A.classifyHarmony(w, sing((x) => x.harm)).pct, 100, 'singing the harmony scores 100%');
  const col = A.classifyHarmony(w, sing((x) => x.mel)); ok(col.pct === 0 && col.collapse === 10, 'singing the tune scores 0% with every note a slip');
  const saved = A.getS();
  A.setS({ __meta: { streak: 0, best: 0, last: '', quick: 0, days: ['2026-11-20', '2026-11-21', '2026-11-22'] } });
  eq(A.benchTodayHTML(), '', 'v71: not offered on Today before the thirds step'); A.getS().__skill = { follow: 'x', find: 'x' }; A.getS().__chk = { runs: [0, 0, 1, 1].map((l) => ({ d: 'x', l, n: 16, z: {} })) };
  ok(A.benchTodayHTML().includes('Monthly check-in') && A.benchTodayHTML().includes('starting point'), 'Today offers the first check-in once there are 3 practice days');
  A.bench().takes.push({ id: 'x', d: A.todayStr(), pct: 40, collapse: 2, audio: false });
  eq(A.benchTodayHTML(), '', 'just done: Today shows nothing');
  ok(A.benchProgHTML().includes('40% on harmony') && A.benchProgHTML().includes('next '), 'Progress lists the take and the next due date');
  A.setS({ __meta: { streak: 0, best: 0, last: '', quick: 0, days: ['2026-11-22'] } });
  eq(A.benchTodayHTML(), '', 'a brand-new user isn’t asked yet');
  A.setS(saved);
}

/* ================================================================ */
/*  v53 — CHORD CHANGES                                              */
/* ================================================================ */
console.log('\n▸ Chord changes: I, IV, V, vi in a key, named by feel and bass');
{
  const MAJOR = [0, 2, 4, 5, 7, 9, 11], pc = (x) => ((x % 12) + 12) % 12;
  const shape = (name) => { const n = A.cdNotes(name, 0), ps = [...new Set(n.voices.map(pc))].sort((a, b) => a - b); return { ps: ps, bass: pc(n.bass) }; };
  const triad = (root, minor) => [root, root + (minor ? 3 : 4), root + 7].map(pc).sort((a, b) => a - b).join();
  eq(shape('I').ps.join(), triad(0), 'I is a major triad on do'); eq(shape('IV').ps.join(), triad(5), 'IV is a major triad on fa');
  eq(shape('V').ps.join(), triad(7), 'V is a major triad on sol'); eq(shape('vi').ps.join(), triad(9, true), 'vi is a MINOR triad on la');
  eq(['I', 'IV', 'V', 'vi'].map((c) => shape(c).bass).join(), '0,5,7,9', 'the bass is the root: do, fa, sol, la');
  ok(['I', 'IV', 'V', 'vi'].every((c) => A.cdNotes(c, 0).voices.every((v) => MAJOR.includes(pc(v)))), 'every chord note is in the key');
  ok(['I', 'IV', 'V', 'vi'].every((c) => { const n = A.cdNotes(c, -3); return n.bass < Math.min(...n.voices) - 5; }), 'the bass sits clearly below the chord');
  const span = Math.max(...['I', 'IV', 'V', 'vi'].map((c) => Math.max(...A.cdNotes(c, 0).voices))) - Math.min(...['I', 'IV', 'V', 'vi'].map((c) => Math.min(...A.cdNotes(c, 0).voices)));
  ok(span <= 10, 'close voicings: the chords move by small steps, like a pianist’s hands (span ' + span + ')');
  let seed = 4; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  let prev = 99, moved = true, inR = true; for (let i = 0; i < 300; i++) { const k = A.cdPickKey(prev, rnd); if (k === prev) moved = false; if (k < -7 || k > 0) inR = false; prev = k; }
  ok(moved && inR, 'keys F3–C4, never the same twice in a row');
  let topOk = true; for (let i = 0; i < 300; i++) { const c = ['I', 'IV', 'V', 'vi'][i % 4], k = -7 + (i % 8), m = A.cdMelody(c, k, rnd), n = A.cdNotes(c, k); if (!A.CD_CHORDS[c].v.map(pc).includes(pc(m - k)) || m <= Math.max(...n.voices) || m > 21) topOk = false; }
  ok(topOk, 'the melody note is one of the chord’s own notes, above the chord, never above A5');
  eq(A.CD_LEVELS[0].choices.join(), 'I,V', 'Start: I or V');
  ok(A.CD_LEVELS[0].choices.every((c) => A.CD_LEVELS[1].choices.includes(c)) && A.CD_LEVELS[1].choices.every((c) => A.CD_LEVELS[2].choices.includes(c)), 'each level keeps the previous one’s chords');
  const g = A.cdGuideHTML(true); ok(['home', 'A-men', 'tense', 'sad', 'lowest note', 'Learn', 'Streak'].every((t) => g.includes(t)), 'guide: how each chord feels, the bass clue, both modes');
  const saved = A.getS(); A.setS({});
  const E = A.chdStore(); A.etRecord(E.learn, '1', 7, 'a'); A.etRecord(E.learn, '1', 9, 'b');
  const rows = A.learnRowsFor(E, A.CD_LEVELS); ok(rows.includes('Level 1') && rows.includes('learn · last 9/10'), 'Progress shows chord learn sessions');
  A.setS(saved);
}

/* ================================================================ */
/*  v54 — PICK IT OUT IN YOUR OWN VOICE                              */
/* ================================================================ */
console.log('\n▸ Pick it out in your own voice: one steady sample, pitch-shifted');
{
  const hz = (semi) => 261.626 * Math.pow(2, semi / 12);
  ok(Math.abs(A.vxRate(-3, hz(-3)) - 1) < 1e-9 && Math.abs(A.vxRate(9, hz(-3)) - 2) < 1e-9, 'rate: 1 on the sung note, 2 an octave up');
  eq(A.vxSampleSemi(-9, 5), -2, 'the sample is sung in the middle of the range');
  const F = 0.05, steady = (sec, f) => Array(Math.round(sec / F)).fill(f), quiet = (sec) => Array(Math.round(sec / F)).fill(0);
  let r = A.vxSampleCheck(quiet(0.5).concat(steady(3, 220), quiet(1)), F);
  ok(r.ok && Math.abs(r.hz - 220) < 0.5 && Math.abs(r.start - 0.5) < 1e-9 && Math.abs(r.len - 3) < 1e-9, 'a held note: found, with where it starts and how long it lasts');
  const vib = Array.from({ length: 60 }, (_, i) => 220 * Math.pow(2, (25 * Math.sin(i / 2)) / 1200));
  ok(A.vxSampleCheck(vib, F).ok, 'natural vibrato (±25 cents) still counts as steady');
  const glide = Array.from({ length: 80 }, (_, i) => 200 * Math.pow(2, i / 80));
  eq(A.vxSampleCheck(glide, F).reason, 'wobbly', 'a slide is rejected as wobbly');
  eq(A.vxSampleCheck(quiet(4).concat(steady(0.6, 220)), F).reason, 'quiet', 'too little voice is rejected as quiet');
  eq(A.vxSampleCheck(steady(1.2, 220).concat(quiet(0.2), steady(1.2, 220)), F).reason, 'wobbly', 'two short pieces don’t add up — it needs 1.5 s in one go');
  const saved = A.getS(); A.setS({});
  eq(A.vxKeyNow(), '1', 'tones: the usual streak key');
  A.vxPref().voice = true; eq(A.vxKeyNow(), '1', 'voice chosen but no sample loaded: still the tones key (it plays tones)');
  ok(A.vxVoiceHTML().includes('Record my voice'), 'voice chosen, no sample: asks you to record one');
  A.vxStore().runs.push({ k: '1v', n: 3 }, { k: '1v', n: 5 }, { k: '1', n: 2 }); A.vxStore().best['1v'] = 5; A.vxStore().best['1'] = 2;
  const rows = A.vxVoiceRows(); ok(rows.includes('your voice') && rows.includes('>5<') && rows.includes('2 runs') && (rows.match(/class="skl"/g) || []).length === 1, 'Progress: separate best for your-voice runs (tone runs not repeated)');
  A.setS(saved);
}

/* ================================================================ */
/*  v55 — TIMING & BLEND LISTEN-BACK                                 */
/* ================================================================ */
console.log('\n▸ Timing & blend: listen-back checklist, hit rates, one focus');
{
  eq(A.TB_ITEMS.filter((i) => i.g === 't').length, 4, 'four timing items'); eq(A.TB_ITEMS.filter((i) => i.g === 'b').length, 3, 'three blend items');
  ok(new Set(A.TB_ITEMS.map((i) => i.k)).size === A.TB_ITEMS.length, 'item keys are unique');
  eq(JSON.stringify(A.tbScore({ in: 1, move: 0, vowel: 1 })), '{"yes":2,"ans":3}', 'score counts answered items only');
  eq(JSON.stringify(A.tbScore(undefined)), '{"yes":0,"ans":0}', 'no answers: 0 of 0');
  const log = [{ a: { in: 1, move: 0, vowel: 0 } }, { a: { in: 1, move: 0, vowel: 1 } }, { a: { in: 0, move: 1 } }];
  const r = A.tbRates(log); ok(r.in.yes === 2 && r.in.n === 3 && r.move.yes === 1 && r.move.n === 3 && r.vowel.n === 2 && r.off.n === 0, 'rates per item');
  eq(A.tbFocus(log), 'move', 'focus = lowest yes-rate (move 1/3 beats vowel 1/2)');
  eq(A.tbFocus([{ a: { vowel: 0 } }]), null, 'one answer is not enough to call a weak spot');
  eq(A.tbFocus([{ a: { in: 1, off: 1 } }, { a: { in: 1, off: 1 } }]), null, 'all yes: no focus');
  eq(A.tbFocus([{ a: { off: 0, in: 0 } }, { a: { off: 1, in: 1 } }]), 'in', 'ties go to the earlier item');
  const saved = A.getS(); A.setS({});
  A.tbSet('rec1', 'practice', 'tb', 'in', 1); A.tbSet('rec1', 'practice', 'tb', 'move', 0);
  ok(A.tbEntry('rec1').a.in === 1 && A.tbEntry('rec1').a.move === 0 && A.tbEntry('rec1').src === 'practice', 'ticks are saved against the take');
  A.tbSet('rec1', 'practice', 'tb', 'in', 1); ok(!('in' in A.tbEntry('rec1').a), 'tapping the same answer again clears it');
  A.tbSet('rec1', 'practice', 'tb', 'move', 1); eq(A.tbEntry('rec1').a.move, 1, 'switching answer replaces it');
  eq(A.tbStore().log.length, 1, 'one entry per take');
  for (let i = 0; i < 130; i++) A.tbSet('x' + i, 'practice', 'tb', 'in', 1);
  eq(A.tbStore().log.length, 120, 'log capped at 120');
  const tOnly = A.tbHTML('bm:z', 'checkin', 't'), both = A.tbHTML('rec9', 'practice', 'tb');
  ok(tOnly.includes('Came in on time') && !tOnly.includes('Same vowel'), 'check-in shows timing only (the tune is synthetic, blend can’t be judged)');
  ok(both.includes('Same vowel') && both.includes('only if both voices'), 'recorder shows blend too, marked as optional');
  A.setS({}); eq(A.tbProgHTML(), '', 'Progress card hidden until there’s a listen-back');
  A.tbSet('a', 'p', 'tb', 'vowel', 0); A.tbSet('b', 'p', 'tb', 'vowel', 0); A.tbSet('b', 'p', 'tb', 'in', 1);
  const pc = A.tbProgHTML(); ok(pc.includes('Your focus: <b>Same vowel</b>') && pc.includes('0/2'), 'Progress names the focus');
  ok(A.tbHTML('c', 'p', 'tb').includes('Your focus from last time: <b>Same vowel</b>'), 'the next checklist reminds you of the focus');
  A.setS(saved);
}

/* ================================================================ */
/*  v56 — DRILL TIMER                                                */
/* ================================================================ */
console.log('\n▸ Drill timer: countdown text and lesson minutes');
{
  eq(A.dtFmt(180000), '3:00', 'three minutes shows 3:00');
  eq(A.dtFmt(179001), '3:00', 'rounds up, so it never shows 2:59 at the start');
  eq(A.dtFmt(61000), '1:01', 'seconds are zero-padded');
  eq(A.dtFmt(900), '0:01', 'the last second still shows a number');
  eq(A.dtFmt(0), 'Time', 'at zero: Time'); eq(A.dtFmt(-5000), 'Time', 'past zero: still Time');
  eq(A.lessonMin({ time: '~15 min' }), 15, 'a lesson’s own “~15 min”');
  eq(A.lessonMin({ time: '~45 min' }), 20, 'capped at 20');
  eq(A.lessonMin({}), 5, 'no time given: 5');
  ok(A.MODULES.every((m) => m.lessons.every((l) => { const n = A.lessonMin(l); return n >= 2 && n <= 20; })), 'every lesson gets a sensible timer');
}

/* ================================================================ */
/*  v57 — LISTEN ON THE GO                                           */
/* ================================================================ */
console.log('\n▸ Listen on the go: a track you can follow without looking');
{
  let seed = 21; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const fsx = require('fs');
  ok(A.LS_CLIPS.every((c) => fsx.existsSync(__dirname + '/listen/' + c + '.m4a')), 'every spoken clip exists in listen/');
  for (const m of [5, 10, 15]) {
    const segs = A.listenPlan(m, { choices: [0, 4, 7], lo: -9, hi: 5 }, rnd), tot = A.lsTotal(segs);
    ok(tot >= m * 60 && tot <= m * 60 + 30, m + ' min: the track lasts ' + Math.round(tot) + ' s (between ' + m * 60 + ' and +30)');
    ok(['follow', 'deg', 'echo'].every((k) => segs.some((x) => x.kind === k)), m + ' min: all three blocks are in it');
    ok(segs.every((x) => x.ev.every((e) => e.t >= 0 && e.t + (e.d || 0) <= x.dur + 1e-9)), m + ' min: nothing spills past the end of its round');
  }
  const segs = A.listenPlan(10, { choices: [0, 4, 7], lo: -9, hi: 5 }, rnd), deg = segs.filter((x) => x.kind === 'deg');
  ok(deg.every((x) => { const q = x.ev.find((e) => e.role === 'q'), c = x.ev.find((e) => e.type === 'clip'), key = x.ev[0].notes[0]; return c.id === A.DEGN[((q.semi - key) % 12 + 12) % 12]; }), 'scale degrees: the voice names the note that was played');
  ok(deg.every((x) => { const q = x.ev.find((e) => e.role === 'q'), next = x.ev.filter((e) => e.t > q.t).map((e) => e.t); return Math.min(...next) - (q.t + q.d) >= 2.9; }), '…after about 3 s of silence to answer in your head');
  ok(deg.every((x) => { const a = x.ev.filter((e) => e.role === 'a'), key = x.ev[0].notes[0], last = a[a.length - 1].semi - key; return last === 0 || last === 12; }), '…and the note then walks home to do');
  ok(deg.every((x) => [0, 4, 7].includes(((x.ev.find((e) => e.role === 'q').semi - x.ev[0].notes[0]) % 12 + 12) % 12)), '…using only the notes of your ladder level');
  const echo = segs.filter((x) => x.kind === 'echo');
  ok(echo.every((x) => { const q = x.ev[0], a = x.ev.filter((e) => e.role === 'a'); return a.some((e) => e.semi === q.semi + 4) && a[0].t - (q.t + q.d) >= 2.4; }), 'echo: 2.5 s to hum, then do and the third above it');
  const fol = segs.filter((x) => x.kind === 'follow'), T = (x, r) => x.ev.filter((e) => e.role === r);
  eq(segs.findIndex((x) => x.kind === 'follow') < segs.findIndex((x) => x.kind === 'deg'), true, 'follow the note comes first, before the scale degrees');
  ok(fol.length >= 8 && fol.every((x, i) => !i || T(x, 'alone')[1].semi !== T(fol[i - 1], 'alone')[1].semi), 'follow: at least 8 rounds in 10 minutes, each in a new key');
  ok(fol.every((x) => T(x, 'alone')[0].semi - T(x, 'alone')[1].semi === 7 && x.ev.filter((e) => e.type === 'clip').map((e) => e.id).join() === 'sol,do'), '…always the do and sol of one key, sol first, and the voice names the one to follow');
  ok(fol.every((x) => [0, 1].every((i) => { const a = T(x, 'alone')[i], m = T(x, 'me')[i], o = T(x, 'other')[i], c = T(x, 'check')[i]; return a.semi === m.semi && m.semi === c.semi && o.semi === T(x, 'alone')[1 - i].semi && a.t + a.d <= m.t && m.t === o.t && m.d === o.d && m.t + m.d <= c.t; })), '…it sounds alone, then the other note joins, then it is alone again to check');
  ok(fol.every((x) => [0, 1].every((i) => T(x, 'me')[i].v > T(x, 'other')[i].v)), '…and the note to follow is the louder of the two');
  ok(fol.every((x) => { const c = x.ev.filter((e) => e.type === 'clip'); return [0, 1].every((i) => T(x, 'alone')[i].t - c[i].t >= 0.6) && c[1].t >= T(x, 'check')[0].t + T(x, 'check')[0].d + 0.8; }), '…no note under the voice, and a breath between the two halves');
  ok(fol.every((x) => x.ev.filter((e) => e.type === 'tone').every((e) => e.semi >= -9 && e.semi <= 5)) && echo.every((x) => x.ev.every((e) => e.semi >= -9 && e.semi <= 5)), 'every sung note stays inside the voice range');
  ok(!A.lsMixHTML(10).includes('Pick it out') && A.lsMixHTML(10).includes('Follow the note'), 'the Listen screen lists Follow the note, not Pick it out');
  ok(A.LS_SLOT.start >= 5.7 && A.LS_SLOT.deg >= 4.3 && A.LS_SLOT.echo >= 4.1 && A.LS_SLOT.follow >= 4.9 && A.LS_SLOT.outro >= 2.5, 'each spoken intro fits its slot (clip lengths measured)');
  ok(A.renderToday().includes('openListen()'), 'Today offers it');
}

/* ================================================================ */
/*  v59 — GITHUB BACKUP + todo.json                                  */
/* ================================================================ */
function mergeTests() {
  console.log('\n▸ Restore merges: nothing on the phone is lost, nothing earned is taken away');
  const saved = A.getS(), J = (x) => JSON.parse(JSON.stringify(x)), les = (o) => Object.assign({ mastered: false, tasks: {}, stds: {}, notes: '', recorded: false, review: '' }, o);
  const phone = () => ({ '1.1': les({ mastered: true, stds: { 0: true, 1: true }, notes: 'soft onset', attempts: [{ t: 300, pass: true }] }), '1.2': les({ stds: { 0: true, 1: false }, jump: { 4: { bestPasses: 7, lastPasses: 7, lastTotal: 10, sessions: 3 } } }),
    __meta: { streak: 2, best: 5, last: '2026-12-24', quick: 4, think: 4, days: ['2026-12-20', '2026-12-23', '2026-12-24'], review: { M3: { hist: [true, false], n: 9, ok: 6, last: '2026-12-24' } } },
    __plan: { mins: 15, goal: 5, since: '2026-11-20', snooze: '', done: { '2026-12-24': { s: ['ears'], n: 3 } } },
    __deg: { best: { '0-l': 4 }, runs: [], learn: { best: { 0: 9 }, runs: [{ d: '2026-12-23', k: '0', n: 8 }, { d: '2026-12-24', k: '0', n: 9 }] }, pref: { l: 1, m: false, learn: true } },
    __bench: { key: 2, takes: [{ id: 'n', d: '2026-12-22', pct: 60 }] }, __profile: { low: 48, high: 67, root: 0, ts: 50 } });
  const old = () => ({ '1.1': les({ stds: { 0: true, 2: true }, notes: 'hum first', attempts: [{ t: 100, pass: false }, { t: 300, pass: true }] }), '1.2': les({ mastered: true, stds: { 1: true }, jump: { 4: { bestPasses: 8, lastPasses: 5, lastTotal: 10, sessions: 2 }, 7: { bestPasses: 3, sessions: 1 } } }),
    __meta: { streak: 1, best: 9, last: '2026-12-22', quick: 2, think: 0, days: ['2026-12-20', '2026-12-22'], review: { M3: { hist: [false], n: 3, ok: 1, last: '2026-12-22' }, P5: { hist: [true], n: 1, ok: 1, last: '2026-12-22' } } },
    __plan: { mins: 10, goal: 4, since: '2026-11-01', snooze: '', done: { '2026-12-22': { s: ['ears', 'voice'], n: 2 }, '2026-12-24': { s: ['voice'], n: 3 } } },
    __deg: { best: { '0-l': 6 }, runs: [{ d: '2026-12-22', k: '0-l', n: 6 }], learn: { best: { 0: 8 }, runs: [{ d: '2026-12-23', k: '0', n: 3 }] }, pref: { l: 0, m: true, learn: false } },
    __bench: { key: 0, takes: [{ id: 'o', d: '2026-11-22', pct: 40 }] }, __tb: { log: [{ id: 'z', d: '2026-12-01', a: { t1: 1 } }] }, __profile: { low: 40, high: 60, root: 3, ts: 10 } });
  const m = A.mergeLessons(phone(), old());
  ok(m['1.1'].mastered && m['1.2'].mastered, 'a lesson mastered on either copy is mastered');
  eq(JSON.stringify(m['1.1'].stds), '{"0":true,"1":true,"2":true}', 'ticks from both copies');
  eq(m['1.1'].notes, 'soft onset\n\nhum first', 'two different notes: both kept');
  eq(m['1.1'].attempts.map((x) => x.t).join(), '100,300', 'attempts joined, no doubles, in time order');
  ok(m['1.2'].jump[4].bestPasses === 8 && m['1.2'].jump[4].lastPasses === 7 && m['1.2'].jump[4].sessions === 3 && m['1.2'].jump[7].bestPasses === 3, 'best score from either, last score from the fuller record');
  eq(m.__meta.days.join(), '2026-12-20,2026-12-22,2026-12-23,2026-12-24', 'practice days joined (newer phone days survive)');
  ok(m.__meta.streak === 3 && m.__meta.best === 9 && m.__meta.last === '2026-12-24', 'streak recounted over the joined days; best streak kept');
  ok(m.__meta.think === 4 && m.__plan.mins === 15 && m.__plan.goal === 5 && m.__plan.since === '2026-11-01', 'this phone keeps its settings; the earlier plan start is kept');
  ok(m.__meta.review.M3.n === 9 && m.__meta.review.P5.n === 1, 'review skills: fuller record, plus the ones only the backup has');
  ok(A.dayComplete(m.__plan.done['2026-12-22']) && m.__plan.done['2026-12-24'].s.slice().sort().join() === 'ears,voice', 'plan ticks joined by day');
  ok(m.__deg.best['0-l'] === 6 && m.__deg.runs.length === 1 && m.__deg.pref.l === 1, 'streak tests: best and runs joined, phone setting kept');
  ok(A.levelPassed(m.__deg.learn.runs), 'an ear level already passed stays passed');
  ok(m.__bench.takes.map((x) => x.id).join() === 'o,n' && m.__bench.key === 2 && m.__tb.log.length === 1 && m.__profile.low === 48, 'check-ins by date, own check-in key, listen-back log added, newer voice range');
  eq(JSON.stringify(A.mergeLessons(m, old())), JSON.stringify(m), 'restoring the same copy again adds nothing');
  eq(JSON.stringify(A.mergeLessons(phone(), phone())), JSON.stringify(phone()), 'restoring an identical copy changes nothing');
  // a wiped phone that has opened the app once
  A.setS({}); A.meta(); A.plan(); const w = A.mergeLessons(J(A.getS()), old());
  ok(w.__plan.goal === 4 && w.__meta.think === 0 && w.__meta.best === 9 && w['1.2'].mastered && w.__meta.days.length === 2 && w.__profile.root === 3 && w.__bench.key === 0, 'a wiped phone gets everything back, settings included');
  // applyBackup reports what it added
  A.setS(phone()); let r = A.applyBackup({ lessons: old() });
  eq(A.restoredMsg(r), 'Restored: 1 practice day and 1 lesson added.', 'the message says what was added');
  r = A.applyBackup({ lessons: old() }); ok(!r.changed && /Nothing to add/.test(A.restoredMsg(r)), 'second time: nothing to add');
  // damaged or hostile files must not break or empty the phone
  const base = JSON.stringify(A.mergeLessons(phone(), {}));
  eq(base, JSON.stringify(phone()), 'an empty backup changes nothing');
  ok(A.applyBackup({ lessons: [] }) === false, 'a list is not a backup');
  [JSON.parse('{"__proto__":{"x":1},"constructor":{"mastered":true},"1.1":null,"1.2":7,"__meta":[],"__plan":"x"}'), { '1.1': { attempts: 'x', stds: 3, jump: [1], rows: { runs: null }, notes: 5 }, __meta: { days: 'x', review: { M3: null } }, __plan: { done: { '2026-12-24': null } }, __deg: { runs: 'x', learn: null, best: [] }, __bench: { takes: [null] }, __tb: { log: {} } }].forEach((bad, i) => {
    let o = null; try { o = A.mergeLessons(phone(), bad); } catch (e) { o = { err: e.stack }; }
    ok(!o.err && o['1.1'].mastered && o['1.1'].attempts.length === 1 && o.__meta.days.length === 3 && o.__plan.mins === 15 && o.__deg.learn.runs.length === 2 && ({}).x === undefined, 'damaged file ' + (i + 1) + ': phone data intact' + (o.err ? ' ' + o.err : ''));
  });
  // random pairs: never lose, never double, always settle
  let sd = 7; const R = (n) => { sd = (sd * 1103515245 + 12345) % 2147483648; return Math.floor(sd / 2147483648 * n); }, D = () => A.addDays('2026-10-01', R(80));
  const rnd = () => { const o = {}; A.FLAT.slice(0, 8).forEach((id) => { if (R(3)) { o[id] = les({ mastered: !R(3), stds: { [R(3)]: true }, tasks: { [R(4)]: !!R(2) }, attempts: Array.from({ length: R(24) }, () => ({ t: R(1e6), pass: !!R(2) })).sort((x, y) => x.t - y.t), rows: { runs: Array.from({ length: R(11) }, () => ({ clean: !!R(2), pct: R(4) })) }, drReps: R(4) }); } });
    const days = [...new Set(Array.from({ length: 1 + R(20) }, D))].sort(); o.__meta = { streak: 1, best: 1 + R(9), last: days[days.length - 1], quick: R(5), days };
    o.__plan = { mins: R(2) ? 10 : 15, goal: 3 + R(3), since: D(), snooze: '', done: {} }; days.forEach((d) => { o.__plan.done[d] = { s: ['ears', 'voice', 'harm'].slice(0, 1 + R(3)), n: 2 + R(2) }; });
    o.__deg = { best: {}, runs: [], learn: { best: {}, runs: Array.from({ length: R(12) }, () => ({ d: D(), k: String(R(3)), n: R(11) })).sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : 0)) } }; return o; };
  let bad = 0, why = '';
  for (let i = 0; i < 400; i++) { const a = rnd(), b = rnd(), ja = JSON.stringify(a), jb = JSON.stringify(b), o = A.mergeLessons(a, b), chk = (c, s) => { if (!c) { bad++; why = why || s + ' #' + i; } };
    chk(ja === JSON.stringify(a) && jb === JSON.stringify(b), 'inputs changed');
    [a, b].forEach((x) => { A.FLAT.slice(0, 8).forEach((id) => { if (!x[id]) return; chk(!x[id].mastered || o[id].mastered, 'mastered lost'); Object.keys(x[id].stds).forEach((k) => chk(o[id].stds[k], 'tick lost')); chk((o[id].drReps || 0) >= x[id].drReps, 'reps lost'); });
      x.__meta.days.forEach((d) => chk(o.__meta.days.includes(d), 'day lost')); chk(o.__meta.best >= x.__meta.best, 'best lost');
      Object.keys(x.__plan.done).forEach((d) => { chk(!A.dayComplete(x.__plan.done[d]) || A.dayComplete(o.__plan.done[d]), 'full day lost'); x.__plan.done[d].s.forEach((s) => chk(o.__plan.done[d].s.includes(s), 'plan tick lost')); });
      ['0', '1', '2'].forEach((k) => chk(!A.levelPassed(x.__deg.learn.runs.filter((q) => q.k === k)) || A.levelPassed(o.__deg.learn.runs.filter((q) => q.k === k)), 'ear level lost')); });
    A.FLAT.slice(0, 8).forEach((id) => { if (o[id]) chk(o[id].attempts.length <= 24 && o[id].rows.runs.length <= 10, 'log too long'); if (a[id]) chk(JSON.stringify(o[id].rows.runs.slice(-a[id].rows.runs.length || 99)) === JSON.stringify(a[id].rows.runs) || !a[id].rows.runs.length, 'phone runs lost'); });
    const again = A.mergeLessons(o, b); chk(JSON.stringify(again) === JSON.stringify(o), 'not settled'); chk(JSON.stringify(A.mergeLessons(o, a)) === JSON.stringify(o), 'own old copy changes it'); }
  ok(!bad, '400 random pairs: nothing lost, nothing doubled, a second restore adds nothing' + (bad ? ' — ' + bad + ' problems, first: ' + why : ''));
  // More tab
  A.setS(phone()); const h = A.renderMore(), at = (s) => h.indexOf(s);
  ok(['Settings and backup', 'Your range', 'Reference', 'GitHub backup', 'Backup file', 'Theme', 'Start over', 'title="build"'].every((s, i, L) => at(s) >= 0 || s === 'title="build"') && at('GitHub backup') < at('Backup file') && at('Backup file') < at('Theme') && at('Theme') < at('Reset all progress'), 'More: settings, GitHub backup, backup file, theme, then reset last');
  ok(/C3 to G4/.test(h), 'More shows the saved voice range');
  ok(A.renderToday().includes('ak-title">Harmony Path') && /ak-eyebrow">\w{3} \d+ \w{3} · \d of 5 this week/.test(A.renderToday()), 'Today: date and week in the small line, the app name as title');
  A.setS(saved);
}
async function ghTests() {
  console.log('\n▸ GitHub backup + todo.json (pure builders, then a mocked network run)');
  const saved = A.getS(), TOKEN = 'test-token-not-real-0123';
  // the public app repo is refused, any case; the -data repo is fine
  ok(['vocal-harmony', 'Vocal-Harmony', 'HARMONY', ' harmony '].every(A.ghPublicRepo), 'public app repo refused, case-insensitively');
  ok(!['vocal-harmony-data', 'harmony-data', 'my-harmony'].some(A.ghPublicRepo), 'the private -data repo is allowed');
  // guard: a wiped phone can't overwrite a fuller GitHub copy
  ok(A.ghGuard(40, 0), 'guard blocks a wiped phone (0 days vs 40 on GitHub)');
  ok(A.ghGuard(10, 7), 'guard blocks a phone with under 80% of the days');
  ok(!A.ghGuard(10, 8) && !A.ghGuard(2, 0) && !A.ghGuard(0, 0), 'guard allows 80%+, and a GitHub copy under 3 days');
  // fixture: Thu 10 Dec 2026, 15-minute plan, ears done; practice days Tue 1, Mon 7, Tue 8, Thu 10
  A.setS({ __plan: { mins: 15, goal: 4, since: '2026-11-01', snooze: '', done: { '2026-12-01': { s: A.planSteps(15), n: 3 }, '2026-12-07': { s: A.planSteps(15), n: 3 }, '2026-12-08': { s: A.planSteps(10), n: 2 }, '2026-12-09': { s: ['ears'], n: 3 }, '2026-12-10': { s: ['ears'], n: 3 } } },
    __meta: { streak: 1, best: 3, last: '2026-12-10', quick: 0, days: ['2026-12-01', '2026-12-07', '2026-12-08', '2026-12-10'] } });
  const td = A.todoData(new Date(2026, 11, 10, 9, 30)), T = td.todo;
  eq(Object.keys(td).join(), 'todo', 'todo.json has one top-level key, todo');
  eq(Object.keys(T).join(), 'at,day,items,week', 'todo keys: at, day, items, week');
  eq(T.day, '2026-12-10', 'day is the local date');
  ok(!isNaN(Date.parse(T.at)) && /Z$/.test(T.at), 'at is an ISO timestamp');
  eq(T.items.length, 3, '15-minute plan: three items');
  ok(T.items.every((x) => Object.keys(x).join() === 't,sub,min,done' && typeof x.t === 'string' && typeof x.sub === 'string' && x.sub.length <= 80 && typeof x.min === 'number' && typeof x.done === 'boolean'), 'every item is {t, sub (<=80), min, done}');
  eq(T.items.map((x) => x.done).join(), 'true,false,false', 'done follows the plan ticks (ears done)');
  eq(T.items[0].t + '|' + T.items[2].t, 'Ears · Scale degrees|Inside harmony · Pick it out', 'titles as on Today');
  ok(/^Voice · /.test(T.items[1].t), 'second item is the Voice step');
  eq(JSON.stringify(T.week), JSON.stringify({ n: 4, aim: 4, days: ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'], full: 2, earsOnly: 2 }), 'week: counted days Mon–Sun (ears-only included, as Harmony’s This week card), full-plan days and the ears-only run ride along');
  eq(A.todoData(new Date(2026, 11, 14, 8)).todo.week.n, 0, 'a new Monday starts the week at 0');
  A.getS().__plan.mins = 10;
  eq(A.todoData(new Date(2026, 11, 10, 9)).todo.items.length, 2, '10-minute plan at home: two items');
  const now = A.todoData(), html = A.renderToday();
  ok(now.todo.items.every((x) => html.includes(x.t)), 'every todo title appears on the real Today screen');
  // hash: ignores the backup timestamp, changes with the date
  const b1 = A.backupData(), b2 = Object.assign({}, b1, { exported: '2001-01-01T00:00:00.000Z' });
  eq(A.ghHash(A.ghHashInput(b1, '2026-12-10')), A.ghHash(A.ghHashInput(b2, '2026-12-10')), 'hash ignores the backup timestamp');
  ok(A.ghHash(A.ghHashInput(b1, '2026-12-10')) !== A.ghHash(A.ghHashInput(b1, '2026-12-11')), 'hash changes with the date (first open each day pushes)');
  ok(!('exported' in JSON.parse(A.ghHashInput(b1, 'x').split('|')[0])), 'hash input drops the timestamp');
  eq(A.ghDaysOf(b1), 4, 'ghDaysOf counts meta().days');
  // applyBackup is the shared restore path
  ok(!A.applyBackup({}) && !A.applyBackup(null) && !A.applyBackup({ lessons: 'x' }), 'restore rejects a non-backup');
  // ---- mocked network ----
  _ls[A.GHK] = JSON.stringify({ owner: 'someone', repo: 'vocal-harmony-data', token: TOKEN });
  ok(A.ghOn(), 'config in its own key turns it on');
  ok(!JSON.stringify(A.backupData()).includes(TOKEN) && !JSON.stringify(A.todoData()).includes(TOKEN), 'the token is not in the backup or todo');
  const remote = { files: {}, n: 0, queue: [] }, log = [];
  sandbox.fetch = async (url, opt) => {
    opt = opt || {}; const method = opt.method || 'GET', file = url.split('/contents/')[1].split('?')[0];
    log.push({ method, file, url, auth: (opt.headers || {}).Authorization, body: opt.body });
    if (method === 'GET') { const f = remote.files[file]; if (!f) return { ok: false, status: 404 };
      return { ok: true, status: 200, json: async () => ({ sha: f.sha, encoding: 'base64', content: Buffer.from(f.text).toString('base64') }) }; }
    const q = remote.queue.length ? remote.queue.shift() : 201; if (q >= 300) return { ok: false, status: q };
    const b = JSON.parse(opt.body); if (remote.files[file] && b.sha !== remote.files[file].sha) return { ok: false, status: 409 };
    remote.files[file] = { sha: 's' + (++remote.n), text: Buffer.from(b.content, 'base64').toString('utf8') }; return { ok: true, status: q };
  };
  delete _ls[A.GHH];
  await A.ghPush(false);
  eq(log.map((x) => x.method + ' ' + x.file).join(', '), 'GET harmony.json, PUT harmony.json, GET todo.json, PUT todo.json', 'first push: backup, then todo.json');
  ok(log.every((x) => x.url.startsWith('https://api.github.com/repos/someone/vocal-harmony-data/contents/') && x.auth === 'Bearer ' + TOKEN), 'every call goes to the -data repo with the token in the header');
  ok(log.filter((x) => x.body).every((x) => !x.body.includes(TOKEN) && !Buffer.from(JSON.parse(x.body).content, 'base64').toString().includes(TOKEN)), 'the token is never in an uploaded file');
  const up = JSON.parse(remote.files['harmony.json'].text), upT = JSON.parse(remote.files['todo.json'].text);
  ok(up.lessons && up.exported && JSON.stringify(up.lessons) === JSON.stringify(A.getS()), 'harmony.json = the Back up progress file');
  eq(Object.keys(upT.todo).join(), 'at,day,items,week', 'uploaded todo.json has the contract shape');
  ok(!!_ls[A.GHH], 'pushed hash remembered');
  log.length = 0; await A.ghPush(false);
  eq(log.length, 0, 'nothing changed: no second push');
  A.getS().__plan.done[A.todayStr ? A.todayStr() : ''] = { s: ['ears'], n: 2 };
  log.length = 0; remote.queue = [409]; remote.files['harmony.json'].sha = 'moved';
  await A.ghPush(false);
  eq(log.filter((x) => x.file === 'harmony.json').map((x) => x.method).join(), 'GET,PUT,GET,PUT', 'a 409 retries with a fresh sha');
  // guard: GitHub holds 40 days, this phone was wiped
  const full = JSON.parse(remote.files['harmony.json'].text); full.lessons.__meta.days = Array.from({ length: 40 }, (_, i) => A.addDays('2026-10-01', i));
  remote.files['harmony.json'] = { sha: 'g40', text: JSON.stringify(full) };
  A.setS({}); delete _ls[A.GHH]; log.length = 0;
  await A.ghPush(false);
  ok(!log.some((x) => x.method === 'PUT'), 'guard: a wiped phone does not overwrite 40 days on GitHub');
  eq(JSON.parse(remote.files['harmony.json'].text).lessons.__meta.days.length, 40, '…and the GitHub copy is untouched');
  log.length = 0; await A.ghPush(true);
  ok(log.some((x) => x.method === 'PUT' && x.file === 'harmony.json'), 'Back up anyway overrides the guard');
  // a public repo in the config never pushes
  _ls[A.GHK] = JSON.stringify({ owner: 'someone', repo: 'Vocal-Harmony', token: TOKEN }); delete _ls[A.GHH]; log.length = 0;
  ok(!A.ghOn(), 'public repo config: off'); await A.ghPush(true);
  eq(log.length, 0, 'public repo: no request at all');
  // clean up
  delete _ls[A.GHK]; delete _ls[A.GHH]; delete _ls[A.GHH + '_at']; delete sandbox.fetch;
  ok(!Object.keys(_ls).some((k) => k.startsWith('harmony_gh')), 'no GitHub settings left behind');
  A.setS(saved);
}

/* ================================================================ */
/*  v63 — PER-ANSWER LOG                                             */
/* ================================================================ */
console.log('\n▸ Answer log: one row per answer, for the weekly review');
{
  const saved = A.getS(); A.setS({});
  const r = A.attLog('deg', { l: '2k', m: 'L', k: 'D♭', q: 're', a: 'mi', ok: 0 });
  ok(r.x === 'deg' && r.q === 're' && r.a === 'mi' && r.ok === 0 && r.d === A.todayStr() && r.id, 'a row keeps drill, level, played, answered, right/wrong and the day');
  ok(!('e' in A.attLog('et', { q: 'Step', a: 'Step', ok: 1, e: '' })), 'empty fields are left out (small backups)');
  for (let i = 0; i < A.ATT_CAP + 50; i++) A.attLog('chd', { q: 'I', a: 'I', ok: 1 });
  const L = A.attStore().log; eq(L.length, A.ATT_CAP, 'the log keeps the latest ' + A.ATT_CAP + ' answers');
  eq(new Set(L.map((x) => x.id)).size, L.length, 'every row has its own id');
  // a real sung trial goes through judgeTrial
  A.setS({}); A.setThink(0);
  const hz = (semi) => 261.626 * Math.pow(2, semi / 12);
  A.setJd({ tgt: 4, root: 0, iv: 4 }); A.afterCue(); for (let i = 0; i < 12; i++) A.feedJump(hz(4), true);
  let j = A.attStore().log.slice(-1)[0]; ok(j && j.x === 'jump' && j.ok === 1 && j.q === 'E4' && j.a === 'E4' && !j.e, 'a clean sung jump is logged as right');
  A.setJd({ tgt: 4, root: 0, iv: 4 }); A.afterCue(); for (let i = 0; i < 4; i++) A.feedJump(hz(1), true); for (let i = 0; i < 12; i++) A.feedJump(hz(4), true);
  j = A.attStore().log.slice(-1)[0]; ok(j.ok === 0 && j.e === 'scoop', 'sliding up into the note is logged as a scoop');
  A.setJd({ tgt: 4, root: 0, iv: 4 }); A.afterCue(); for (let i = 0; i < 12; i++) A.feedJump(hz(6), true);
  j = A.attStore().log.slice(-1)[0]; ok(j.ok === 0 && j.e === 'off' && j.a === 'F#4', 'an off-pitch trial records the note actually sung');
  // restore joins two phones' logs without doubling
  const a = { __att: { log: [{ id: 'a1', d: '2026-12-20', x: 'deg', q: 'do', a: 'do', ok: 1 }, { id: 's1', d: '2026-12-21', x: 'deg', q: 'mi', a: 'sol', ok: 0 }] } };
  const b = { __att: { log: [{ id: 's1', d: '2026-12-21', x: 'deg', q: 'mi', a: 'sol', ok: 0 }, { id: 'b1', d: '2026-12-19', x: 'chd', q: 'V', a: 'IV', ok: 0 }] } };
  const m = A.mergeLessons(a, b).__att.log;
  ok(m.length === 3 && m.map((x) => x.id).sort().join() === 'a1,b1,s1', 'restore joins both logs by id, no duplicates');
  A.setS(saved);
}

/* ================================================================ */
/*  v64 — FIND DO FIRST (scale degrees)                              */
/* ================================================================ */
console.log('\n▸ Scale degrees: Find do first (3-second gap)');
{
  const saved = A.getS(), st0 = sandbox.setTimeout, ct0 = sandbox.clearTimeout;
  let q = [], id = 0; sandbox.setTimeout = (f, ms) => { q.push({ id: ++id, f, ms }); return id; }; sandbox.clearTimeout = (i) => { q = q.filter((x) => x.id !== i); };
  const at = (ms) => q.filter((x) => x.ms === ms).length;
  const fire = (ms) => { const due = q.filter((x) => x.ms <= ms); q = q.filter((x) => x.ms > ms); due.forEach((x) => x.f()); };
  eq(A.dgNoteAt(false), 2.65, 'gap off: the note comes when it always did');
  ok(Math.abs(A.dgNoteAt(true) - 2.15 - 3) < 1e-9, 'gap on: 3 seconds of silence after the last chord ends');
  A.setS({ __deg: { best: {}, runs: [], pref: { l: 0, m: true, learn: true } } });
  A.dgLoadPref(); eq(A.getDg().gap, false, 'off until chosen, also for settings saved before v64');
  A.startDG(); ok(at(2650) === 1 && q.length === 1, 'gap off: answers open at 2.65 s, nothing else waiting');
  fire(2650); A.answerDG(A.getDg().deg); ok(!('e' in A.attStore().log.slice(-1)[0]), 'gap off: the answer row has no gap flag');
  A.toggleDGGap(); eq(A.getDg().gap, false, 'cannot be switched in the middle of a session');
  A.stopDG(); q = [];
  A.toggleDGGap(); eq(A.getS().__deg.pref.gap, true, 'the choice is remembered');
  A.startDG(); ok(at(1650) === 1 && at(5150) === 2 && at(2650) === 0, 'gap on: hum prompt on the last chord; note and answers together at 5.15 s');
  fire(2650); eq(A.getDg().state, 'cue', 'answers stay shut during the gap');
  fire(5150); eq(A.getDg().state, 'answer', 'answers open as the note sounds');
  A.dgPlay(true); ok(at(5150) === 1, 'Key + note replays with the gap too');
  A.dgPlay(true); ok(at(5150) === 1, 'a second tap replaces the waiting note, not doubles it');
  A.dgPlay(false); ok(at(5150) === 0 && at(1650) === 0, 'tapping Note cancels the waiting one');
  A.dgPlay(true); A.answerDG(A.getDg().deg); ok(at(5150) === 0, 'answering cancels a waiting note, so it cannot sound over the walk home');
  eq(A.attStore().log.slice(-1)[0].e, 'gap', 'answers given with the gap are marked for the weekly review');
  A.stopDG(); eq(q.length, 0, 'Stop leaves nothing waiting'); A.startDG(); A.stopDG(); eq(q.length, 0, 'Stop during the gap: the note never sounds');
  A.openDegFromPlan(); eq(A.getDg().gap, true, 'opening from Today keeps the gap');
  A.toggleDGGap(); ok(A.dgGuideHTML(true).includes('Find do first'), 'guide explains it');
  sandbox.setTimeout = st0; sandbox.clearTimeout = ct0; A.setS(saved);
}

/* ================================================================ */
/*  v65 — TODAY'S EARS STEP KEEPS THE DRILL SETTINGS                 */
/* ================================================================ */
console.log('\n▸ Today: the Ears step opens with the settings last used');
{
  const saved = A.getS(), day = A.todayStr();
  const passed0 = { best: { 0: 9 }, runs: [{ d: 'a', k: '0', n: 9 }, { d: 'b', k: '0', n: 9 }] };
  const row = () => { A.plan().done[day] = { s: ['voice'], n: 2 }; return A.todoItems(A.plan(), day)[0].sub; };   // a home step started: the home rows are sent
  A.setS({ __deg: { best: {}, runs: [], learn: passed0 } });
  eq(JSON.stringify(A.dgPlanPref()), JSON.stringify({ l: 1, m: false, learn: true, gap: false }), 'nothing saved yet: the ladder level, one key');
  A.setS({ __deg: { best: {}, runs: [], learn: passed0, pref: { l: 0, m: true, learn: false, gap: true } } });
  A.openDegFromPlan(); const g = A.getDg();
  ok(g.level === 0 && g.move && g.gap, 'saved level, new keys and gap are all kept, even below the ladder level');
  eq(g.learn, true, 'always a Learn session from Today');
  ok(A.getS().__deg.pref.l === 0 && A.getS().__deg.pref.m === true, 'opening from Today does not overwrite the saved choice');
  eq(row(), 'One Learn session · Start · new keys', 'the row (and todo.json) says what will open');
  ok(A.renderToday().includes('>' + row() + '<'), 'Today shows the same words as todo.json');
  A.setS({ __deg: { best: {}, runs: [], pref: { l: 2, m: false, learn: true } } }); eq(row(), 'One Learn session · Level 2', 'one key: no "new keys"');
  A.setS({ __deg: { best: {}, runs: [], pref: { l: 9, m: true } } }); eq(A.dgPlanPref().l, 0, 'a damaged level falls back to the ladder');
  A.setS(saved);
}

/* ================================================================ */
/*  v71 — FIVE-STEP LADDER, WEEKLY EAR CHECK, THE WALK FINISHES THE DAY */
/* ================================================================ */
console.log('\n▸ The ladder: five skills, not drill scores');
{
  const saved = A.getS(), chk = (l, ...n) => n.map((x) => ({ d: 'x', l, n: x, z: {} }));
  // old Learn scores do not count any more, but still give a new phone its drill level
  const R = (s) => ({ best: {}, runs: s.split(' ').map((x) => { const p = x.split(':'); return { d: 'x', k: p[0], n: +p[1] }; }) });
  ok(A.earLadder(R('0k:8 0k:9')).passed[0] && !A.earLadder(R('0:8 0k:9')).passed[0], 'old ladder: one-key and new-key sessions are still not mixed');
  A.setS({ __deg: { best: {}, runs: [], learn: R('0:10 0:10 1:9 1:9 2:9 2:9') } });
  eq(JSON.stringify(A.skillLadder()), JSON.stringify({ passed: [false, false, false, false, false], cur: 0 }), 'old one-key passes do not flatter: step 1 of 5');
  let h = A.ladderHTML(); ok(h.includes('0 of 5 steps passed') && h.includes('now: follow a note') && h.split('This feels easy now').length === 2 && !h.includes('>Undo<'), 'card: step 1 is current, with one button');
  A.setSkill('follow', true); eq(A.skillLadder().cur, 1, '"This feels easy now" moves to step 2');
  h = A.ladderHTML(); ok(h.includes("setSkill('find',true)") && h.includes("setSkill('follow',false)"), '…step 2 has the button now, step 1 an Undo');
  A.setSkill('find', true); h = A.ladderHTML(); ok(A.skillLadder().cur === 2 && h.includes("setSkill('find',false)") && !h.includes("setSkill('follow',false)") && !h.includes('This feels easy now'), 'steps 3 on have no button; only the latest hand-ticked step can be undone');
  A.setSkill('find', false); eq(A.skillLadder().cur, 1, 'Undo goes back');
  A.setSkill('find', true); A.getS().__chk = { runs: chk(0, 16) }; eq(A.skillLadder().cur, 2, 'one check at 15+ is not enough'); ok(A.ladderHTML().includes('Last: 16.'), '…the row shows the last score');
  A.getS().__chk = { runs: chk(0, 15, 15) }; eq(A.skillLadder().cur, 3, 'two in a row pass do or sol');
  A.getS().__chk = { runs: chk(0, 15, 15, 3).concat(chk(1, 15, 14, 15)) }; eq(A.skillLadder().cur, 3, 'a pass stays; 15, 14, 15 is not two in a row');
  A.getS().__chk = { runs: chk(0, 15, 15).concat(chk(1, 15, 18)) }; eq(A.skillLadder().cur, 4, 'then do, mi or sol');
  A.getS()['2.2'] = { mastered: false, stds: { 0: true } }; eq(A.skillLadder().cur, 4, 'the steady-root standard alone does not pass the third');
  A.getS()['2.2'].stds[1] = true; eq(A.skillLadder().cur, 5, 'random roots passes it'); ok(A.ladderHTML().includes('5 of 5 steps passed'), 'all five');
  A.setS(saved);
}

console.log('\n▸ Weekly ear check: the same balanced test, no answers until the end');
{
  let seed = 5; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (const l of [0, 1]) {
    const ds = Array.from({ length: 60 }, () => A.ckDeck(l, rnd)), ch = A.DG_LEVELS[l].choices, per = 18 / (ch.length * 3);
    ok(ds.every((q) => q.length === 18 && ch.every((d) => [0, 1, 2].every((z) => q.filter((x) => x.d === d && x.z === z).length === per))), 'level ' + l + ': 18 questions, every note ' + per + ' times in low, middle and high keys');
    ok(ds.every((q) => q.every((x, i) => A.CK_ZONES[x.z].includes(x.k) && (!i || x.k !== q[i - 1].k))), '…each key in its zone, never the same key twice in a row');
    ok(ds.every((q) => ch.every((d) => [0, 1, 2].every((z) => new Set(q.filter((x) => x.d === d && x.z === z).map((x) => x.k)).size === per))), '…and no question asked twice');
  }
  eq(A.CK_ZONES.map((z) => A.keyName(z[0]) + '–' + A.keyName(z[3])).join(), 'F–A♭,A–C,D♭–E', 'low, middle and high cover all 12 keys');
  const due = (d, t) => A.ckDue([{ d }], t);
  ok(A.ckDue([], '2026-12-30') && !due('2026-12-28', '2027-01-03') && due('2027-01-03', '2027-01-04'), 'one check a week, Monday to Sunday');
  const r = (...n) => n.map((x) => ({ l: 0, n: x })), M = A.ckMsg;
  ok(/starting point.*about 9\./.test(M(r(10))) && /about 6\./.test(M([{ l: 1, n: 8 }])), 'first check: a starting point, and what guessing would get');
  ok(/About the same as last time \(10\)/.test(M(r(10, 13))) && /About the same/.test(M(r(10, 7))), 'a change of 3 is not called progress or a slip');
  ok(/^Up 4 /.test(M(r(10, 14))) && /^Down 4 .*normal/.test(M(r(14, 10))), 'a change of 4 is');
  ok(/Do that again/.test(M(r(10, 15))) && /step passed.*adds mi/.test(M(r(15, 15))), '15 once, then twice');
  ok(/starting point/.test(M(r(15, 15).concat([{ l: 1, n: 7 }]))), 'the first check with mi is a new starting point, not a drop');
  ok(![r(3), r(14, 2)].some((x) => /fail|bad|poor|worse/i.test(M(x))), 'no scolding words');
  const z = (a, b) => ({ l: 0, d: 'x', n: 1, z: { do: a, sol: b } });
  let w = A.ckWeak([z([3, 2, 2], [1, 2, 3]), z([3, 3, 3], [0, 2, 3])], 0); eq([w.nm, w.z, w.n, w.of].join(), 'sol,0,1,6', 'weakest spot is added up over the last checks');
  eq(A.ckWeak([z([3, 3, 3], [3, 3, 3])], 0), null, 'nothing missed: no weakest spot');

  // a whole run
  const saved = A.getS(), st0 = sandbox.setTimeout, ct0 = sandbox.clearTimeout;
  let q = [], id = 0; sandbox.setTimeout = (f, ms) => { q.push({ id: ++id, f, ms }); return id; }; sandbox.clearTimeout = (i) => { q = q.filter((x) => x.id !== i); };
  const fire = (ms) => { const d = q.filter((x) => x.ms <= ms); q = q.filter((x) => x.ms > ms); d.forEach((x) => x.f()); };
  A.setS({}); ok(A.ckTodayHTML().includes('starting point'), 'Today offers the first one');
  A.openCheck(); q = []; A.startCK(); let c = A.getCk();
  ok(c.active && q.some((x) => x.ms === 5150), 'the note comes 3 s after the chords, every time');
  A.ckAnswer(c.qs[0].d); eq(A.getCk().i, 0, 'no answer before the note');
  A.stopCK(); ok(q.length === 0 && !A.getS().__chk && !A.getS().__att, 'Stop saves nothing and leaves no sound waiting');
  A.startCK(); A.closeDetail(); ok(!A.getCk().active && !q.some((x) => x.ms === 5150), 'closing the screen stops it too');
  A.openCheck(); q = []; A.startCK(); c = A.getCk();
  for (let i = 0; i < 18; i++) { const d = c.qs[i]; fire(5150); A.ckAnswer(d.d === 7 && d.z === 0 ? 0 : d.d); if (i < 17) { eq(A.getS().__att, undefined, 'question ' + (i + 1) + ': nothing recorded yet'); fire(900); } }
  const S = A.getS(), run = S.__chk.runs[0];
  ok(S.__chk.runs.length === 1 && run.n === 15 && run.l === 0 && run.d === A.todayStr() && JSON.stringify(run.z.sol) === '[0,3,3]' && JSON.stringify(run.z.do) === '[3,3,3]', 'result: 15 of 18, all three misses on sol in low keys');
  ok(S.__att.log.length === 18 && S.__att.log.every((x) => x.x === 'chk' && x.l === '0' && ['do', 'sol'].includes(x.q)) && S.__att.log.filter((x) => !x.ok).every((x) => x.q === 'sol' && x.a === 'do'), 'all 18 answers go to the weekly log');
  ok(S.__plan.done[A.todayStr()].s.join() === 'ears', 'it counts as the Ears step');
  eq(A.ckTodayHTML(), '', 'done for the week: the card goes'); A.startCK(); ok(!A.getCk().active, '…and it cannot be started again');
  const h2 = A.ckProgHTML(); ok(h2.includes('15 of 18') && h2.includes('sol in low keys') && h2.includes('0 of 3') && !h2.includes('openCheck'), 'Progress shows the score, the table and the weakest spot');
  const m = A.mergeLessons({ __chk: { runs: [{ id: 'a', d: '2026-12-30', l: 0, n: 9 }] } }, { __chk: { runs: [{ id: 'a', d: '2026-12-30', l: 0, n: 9 }, { id: 'b', d: '2026-12-21', l: 0, n: 8 }] }, __skill: { follow: 'x' } });
  ok(m.__chk.runs.map((x) => x.id).join() === 'b,a' && m.__skill.follow === 'x', 'restore joins checks by id, in date order, and keeps the hand-ticked steps');
  // Learn has no score
  A.setS({}); A.degStore(); A.finishLearnDG(); ok(A.getS().__deg.learn.runs.length === 1, 'Learn sessions are still saved');
  sandbox.setTimeout = st0; sandbox.clearTimeout = ct0; A.setS(saved);
}

console.log('\n▸ The walking track finishes the day');
{
  const saved = A.getS(), t = A.todayStr(), W = { s: ['walk'], n: 2 }, now = new Date();
  A.setS({});
  let T = A.todoData(now).todo; ok(T.items.length === 1 && T.items[0].t === 'Walk · Listen on the go' && !T.items[0].done && T.items[0].sub.length <= 80, 'nothing done: the Today app gets one item, the walk (or at home)');
  const a = { duration: 100, currentTime: 79 }; A.setLs(a, true); A.lsCheck(); ok(!A.getS().__plan.done[t], '79% heard: not yet');
  a.currentTime = 80; A.setLs(a, false); A.lsCheck(); ok(!A.getS().__plan.done[t], 'a track left at its end from another day cannot tick today');
  A.setLs(a, true); A.lsCheck(); ok(A.dayDone(A.getS().__plan.done[t]) && !A.getArmed(), '80% heard after pressing Play: the day is done');
  let h = A.renderToday(); ok(h.includes('Done for today') && h.includes('1 of 4 this week') && h.includes('Extra, only if you like'), 'Harmony says so, and the home steps become extra');
  T = A.todoData(now).todo; ok(T.items.length === 1 && T.items.every((x) => x.done) && T.week.n === 1 && h.includes(T.items[0].t), 'the Today app gets a finished day that counts for the week');
  A.setS({}); A.planTick('voice'); T = A.todoData(now).todo; eq(T.items.map((x) => x.done).join(), 'false,true', 'started at home: Ears and Voice are sent instead');
  A.planTick('ears'); ok(A.todoData(now).todo.items.every((x) => x.done), 'both done at home finishes the day too');
  ok(!A.dayComplete(W) && !A.dayDone({ s: ['ears'], n: 2 }), 'a walk is not a full home plan, and the ears drill alone does not finish a day');
  // ears-only watch: still counts walks, never on a finished day
  const done = {}; [1, 2, 3].forEach((i) => { done[A.addDays(t, -i)] = W; });
  A.setS({ __plan: { mins: 10, goal: 4, since: '2026-01-01', snooze: '', done } });
  ok(A.earsOnlyRun(A.plan(), t) === 3 && /add the Voice lesson/.test(A.planStatus(A.plan(), [], t + '').msg + A.planStatus(A.plan(), [A.addDays(t, -1)], t).msg), 'after 3 walks in a row it still suggests a Voice lesson');
  A.planTick('walk'); ok(A.todoData(now).todo.week.earsOnly === 0 && !/Voice/.test(A.planStatus(A.plan(), [A.addDays(t, -1)], t).msg), '…but says nothing once today is done');
  // the track follows the ladder
  A.setS({}); let o = A.lsOpts(); const k1 = o.key; ok(!o.find && A.listenPlan(10, o).some((x) => x.kind === 'follow') && !A.listenPlan(10, o).some((x) => x.kind === 'find'), 'step 1: Follow the note');
  A.setSkill('follow', true); o = A.lsOpts(); const p = A.listenPlan(10, o), f = p.filter((x) => x.kind === 'find');
  ok(o.find && o.key !== k1 && f.length >= 7 && !p.some((x) => x.kind === 'follow') && A.lsMixHTML(10).includes('Find the note'), 'step 2: Find the note, and an old track is dropped');
  ok(f.every((x) => { const c = x.ev.filter((e) => e.type === 'clip'), ck = x.ev.filter((e) => e.role === 'check'), qs = x.ev.filter((e) => e.role === 'q'); return c.map((e) => e.id).join() === 'sol,do' && ck[0].semi - ck[1].semi === 7 && [0, 1].every((i) => ck[i].t - c[i].t >= 3.5 && qs[i * 2].t + qs[i * 2].d <= c[i].t && qs[i * 2 + 1].semi - qs[i * 2].semi === 7); }), 'find: both notes, the name, 3 s to hum, then that note alone');
  ok([5, 10, 15].every((m) => { const s = A.listenPlan(m, o), tot = A.lsTotal(s); return tot >= m * 60 && tot <= m * 60 + 30 && s.every((x) => x.ev.every((e) => e.t >= 0 && e.t + (e.d || 0) <= x.dur + 1e-9)); }), 'find tracks keep their length and nothing spills over');
  A.setLs(null, false); A.setS(saved);
}

/* ================================================================ */
/*  v67 — LISTEN ON THE GO FOLLOWS THE DRILL LEVEL                   */
/* ================================================================ */
console.log('\n▸ Listen on the go: same level as the scale-degree drill');
{
  const saved = A.getS(), two = (k) => [{ d: 'x', k, n: 9 }, { d: 'x', k, n: 9 }];
  const learn = { best: {}, runs: [].concat(two('0'), two('1'), two('2')) };
  A.setS({ __deg: { best: {}, runs: [], learn, pref: { l: 0, m: true, learn: true, gap: true } } });
  let o = A.lsOpts(); ok(o.level === 0 && o.choices.join() === '0,7', 'drill on Start, ladder at Level 3: the track asks do or sol only');
  const said = new Set(); A.listenPlan(10, o).filter((x) => x.kind === 'deg').forEach((x) => x.ev.forEach((e) => { if (e.type === 'clip') said.add(e.id); }));
  ok([...said].every((x) => x === 'do' || x === 'sol'), 'the voice only ever answers do or sol');
  ok(A.lsMixHTML(10).includes(A.DG_LEVELS[0].name), 'the Listen screen names that level');
  A.setS({ __deg: { best: {}, runs: [], learn, pref: { l: 1, m: false, learn: true } } }); eq(A.lsOpts().level, 1, 'move the drill to Level 1 and the track follows');
  A.setS({ __deg: { best: {}, runs: [], learn } }); eq(A.lsOpts().level, 3, 'no drill settings saved yet: the ladder level');
  A.setS(saved);
}

/* ================================================================ */
/*  v68 — LISTEN ON THE GO: NEW KEY EVERY ROUND                      */
/* ================================================================ */
console.log('\n▸ Listen on the go: new key every round, like the drill');
{
  const saved = A.getS(), set = (m) => A.setS({ __deg: { best: {}, runs: [], pref: { l: 0, m, learn: true } } });
  // the key of a round = its last chord's lowest upper note
  const keys = (o) => A.listenPlan(15, o).filter((x) => x.kind === 'deg').map((x) => x.ev.filter((e) => e.type === 'chord')[3].notes[0]);
  set(true); let o = A.lsOpts(), k = keys(o);
  ok(k.length > 20 && k.every((x, i) => !i || x !== k[i - 1]), 'new keys on: no two rounds in a row share a key');
  const bad = A.listenPlan(15, o).filter((x) => x.kind === 'deg').filter((x) => { const c = x.ev.filter((e) => e.type === 'chord')[3], q = x.ev.find((e) => e.role === 'q'), a = x.ev.filter((e) => e.role === 'a').pop(), v = x.ev.find((e) => e.type === 'clip'); const d = q.semi - c.notes[0]; return !o.choices.includes(d) || A.DEGN[d] !== v.id || (a.semi - c.notes[0]) % 12 !== 0; });
  eq(bad.length, 0, 'every round: the note, the spoken answer and the walk home all belong to that round’s key');
  ok(A.lsMixHTML(10).includes('new key every round'), 'the Listen screen says so');
  const onKey = o.key;
  set(false); o = A.lsOpts(); k = keys(o);
  ok(k.slice(0, 6).every((x) => x === k[0]) && k[6] !== k[0], 'new keys off: one key for 6 rounds, then another');
  ok(!A.lsMixHTML(10).includes('new key every round') && o.key !== onKey, '…no mention of it, and a track made the other way counts as out of date');
  A.setS(saved);
}

/* ================================================================ */
/*  v69 — A MISS SHOWS WHERE DO WAS                                  */
/* ================================================================ */
console.log('\n▸ Scale degrees: a miss plays do–mi–sol, then the note again');
{
  const names = (d) => A.dgMissPlan(d).map((x) => A.DEGN[x.v % 12]).join(' ');
  eq([0, 4, 7].map(names).join('|'), 'do mi sol do|do mi sol mi|do mi sol sol', 'do, mi, sol: the chord from do upwards, then the missed note');
  eq([2, 5, 9, 11].map(names).join('|'), 'do re do|do fa mi re do|do la ti do|do ti do', 'other notes: do first, then the walk home');
  const all = [0, 2, 4, 5, 7, 9, 11].map(A.dgMissPlan);
  ok(all.every((p) => p[0].v === 0 && p[0].t === 0), 'every miss starts on the do of the chord, not the high one');
  ok(all.every((p) => p.every((x, i) => !i || x.t >= p[i - 1].t + p[i - 1].d - 1e-9)), 'one note at a time, never overlapping');
  ok(all.every((p) => p[p.length - 1].t + p[p.length - 1].d <= 4), 'over within 4 seconds');
  ok(A.dgMissHTML(7).split('class="dg-w"').length === 5 && /sol<\/span><span class="dg-arr"[^>]*>→<\/span><span class="dg-w">sol/.test(A.dgMissHTML(7)), 'the names are on screen, the repeat after an arrow');
  const saved = A.getS(), st0 = sandbox.setTimeout, ct0 = sandbox.clearTimeout;
  let q = [], id = 0; sandbox.setTimeout = (f, ms) => { q.push({ id: ++id, f, ms }); return id; }; sandbox.clearTimeout = (i) => { q = q.filter((x) => x.id !== i); };
  A.setS({ __deg: { best: {}, runs: [], pref: { l: 0, m: true, learn: true, gap: false } } }); A.dgLoadPref();
  const round = (right) => { const due = q.filter((x) => x.ms === 2650); q = q.filter((x) => x.ms !== 2650); due.forEach((x) => x.f()); const d = A.getDg().deg; A.answerDG(right ? d : (d ? 0 : 7)); };
  A.startDG(); round(true); eq(A.getDg().lights, 0, 'a right answer still walks home, no names lit');
  A.stopDG(); q = []; A.startDG(); round(false);
  eq(A.getDg().lights, 8, 'a miss lights and dims its four names');
  ok(q.some((x) => x.ms === 350) && Math.max(...q.map((x) => x.ms)) === 350 + 2800 + 700, 'the next round waits until it has finished');
  A.stopDG(); eq(q.length, 0, 'Stop leaves nothing waiting');
  sandbox.setTimeout = st0; sandbox.clearTimeout = ct0; A.setS(saved);
}

/* ================================================================ */
/*  v73: finish a lesson, minutes finish the day, the visit log       */
/* ================================================================ */
console.log('\n▸ Finish lesson: the mic passes you, listening back is advice');
{
  const saved = A.getS(), les = (o) => Object.assign({ mastered: false, tasks: {}, stds: {}, notes: '', recorded: false, review: '', attempts: [] }, o);
  A.MODULES.forEach((m) => m.lessons.forEach((l) => {
    const auto = new Set(); A.autoChecks(l).forEach((c) => (c.stds || []).forEach((i) => auto.add(i)));
    if (l.cp || !l.auto) { ok(!l.advice && A.gateStds(l).length === l.stds.length, l.id + ': every standard is still needed'); return; }
    ok(A.gateStds(l).every((i) => auto.has(i)), l.id + ': the app can tick everything the Finish button needs');
    l.stds.forEach((s, i) => { if (!auto.has(i)) ok((l.advice || []).includes(i) && /listening back/.test(s), l.id + ' std ' + i + ': only a listening-back standard may be advice'); });
    (l.advice || []).forEach((i) => ok(!auto.has(i), l.id + ': advice is never something the app scores'));
  }));
  const L = A.lessonById('1.1'), g0 = sandbox.document.getElementById, els = {};
  sandbox.document.getElementById = (i) => els[i] || (els[i] = stubEl());
  const pass4 = [1, 2, 3, 4].map((x) => ({ t: x, note: 'F3', scoop: 'ok', locked: 8, pass: true, nc: true }));
  A.setS({ '1.1': les({ stds: { 0: true, 1: true }, attempts: pass4 }) });   // the owner's record on 30 Dec, in shape
  ok(A.readyToFinish(L, A.getS()['1.1']), '1.1 with the scored standards met is ready to finish');
  A.openLesson('1.1'); let f = els.dFoot.innerHTML;
  ok(/class="master-btn ready" onclick="markMastered\(\)">Finish lesson</.test(f) && /The app has passed you\. Listening back to a recording is still worth doing\./.test(f), 'on open: passed, and one Finish button, without another hold');
  ok(!/<button/.test(els.lessonLog.innerHTML) && /The app has passed you/.test(els.lessonLog.innerHTML), 'the live log says so too, without a second button');
  ok(/not needed to finish/.test(els.dBody.innerHTML) && els.stdMeta.textContent === '2 of 2', 'the listening-back line is marked optional and not counted');
  eq(A.voiceSub('1.1'), 'You’ve passed. Open it and tap Finish lesson', 'Today says it is only waiting for the tap');
  A.markMastered(); ok(A.isMastered('1.1') && A.nextLessonId() === '1.2' && !A.getS()['1.1'].stds[2], 'Finish opens the next lesson and does not claim you listened back');
  A.setS({ '1.1': les({ stds: { 0: true, 2: true } }) }); A.openLesson('1.1');
  ok(!A.readyToFinish(L, A.getS()['1.1']) && /notready/.test(els.dFoot.innerHTML) && /1 of 2 so far/.test(els.dFoot.innerHTML), 'one scored standard missing: not ready, even with listening back ticked');
  A.setS({ '1.1': les({ stds: { 0: true, 1: true } }) }); A.openLesson('1.1');
  ok(/Every standard is ticked\./.test(els.dFoot.innerHTML) && !/app has passed/.test(els.dFoot.innerHTML), 'ticked by hand with no passing holds: never says the app passed you');
  const S5 = {}; A.FLAT.forEach((id) => { S5[id] = les({ mastered: true }); }); const F = A.FLAT[A.FLAT.length - 1], C = A.lessonById(F);
  S5[F] = les({ stds: Object.fromEntries(C.stds.map((_, i) => [i, true])) }); A.setS(S5); A.openLesson(F);
  ok(!A.readyToFinish(C, S5[F]) && /notready/.test(els.dFoot.innerHTML) && !/<button/.test(els.lessonLog.innerHTML), 'the final checkpoint still waits for its recording');
  sandbox.document.getElementById = g0; A.closeDetail(); A.setUs({ cur: null }); A.setS(saved);
}
console.log('\n▸ Minutes: any 10 finish the day, added up');
{
  const saved = A.getS(), t = A.todayStr(), rec = () => A.plan().done[t] || { s: [] }, now0 = Date.now;
  A.setS({}); A.setUs({ cur: null, scr: '' });
  A.useAdd('today', 900); A.useAdd('practice', 900); A.useAdd('path', 900);
  ok(A.useSecs(t) === 0 && !rec().s.length, 'time on the tabs is not practice');
  ok(/Any 10 minutes counts/.test(A.renderToday()), 'Today states the rule before you start');
  A.useAdd('ear', 200); A.useStart(); ok(!A.useAdd('chord', 399), 'under ten minutes: not done');
  ok(A.useSecs(t) === 599 && !A.dayDone(rec()), 'minutes add up across visits');
  let h = A.renderToday(); ok(/9 of 10 min today/.test(h) && /width:100%|width:99%/.test(h), 'Today shows the minutes so far');
  eq(A.todoData().todo.items.map((x) => x.sub).join(), '9 of 10 min so far', 'todo.json carries them');
  ok(A.useAdd('pick', 1) === true && rec().s.join() === 'mins' && A.dayDone(rec()), 'the tenth minute finishes the day');
  ok(A.useAdd('pick', 5) === false, 'and says so once');
  h = A.renderToday(); ok(/Done for today/.test(h) && />10 min today</.test(h) && /Extra, only if you like/.test(h) && !/so far/.test(h), 'Today: done');
  ok(A.weekInfo(A.plan(), A.weekStartOf(t), t).complete === 1 && A.meta().days.includes(t), 'it counts for the week and the calendar');
  const T = A.todoData().todo; ok(T.items.length === 1 && T.items[0].done === true && T.items[0].min === 10 && T.week.n === 1, 'todo.json: one done item, the week counted');
  // v74: the week card, framed as in Guitar Trainer
  { A.setS({}); A.plan().goal = 4; const d1 = A.weekStartOf(t); A.plan().done[d1] = { s: ['walk'], n: 2 }; A.plan().since = A.addDays(t, -60); A.meta().days = [A.addDays(t, -1)];
    const h4 = A.renderToday(), i = h4.indexOf('>This week<'), card = h4.slice(i, h4.indexOf('</section>', i)), at = (s) => h4.indexOf(s);
    ok(i > at('Voice · ') && i < at('Test out') && i < at('ear check') && i < at('>Your ear<'), 'This week sits right under today’s session');
    eq(card.replace(/<[^>]+>/g, ''), '>This week1 of 4 this week', 'the card is dots and one count: no goal button, no rule');
    eq((card.match(/class="ak-dot /g) || []).length, 7, 'seven dots');
    eq((h4.match(/1 of 4 this week/g) || []).length, 2, 'the count shows once in the header and once in the card');
    ok(!/to go|days left/.test(h4) && !/<p[^>]*><\/p>/.test(h4), 'an ordinary day has no second count and no empty line');
    eq((h4.match(/Any 10 minutes counts\. If it’s busy, just do Ears\./g) || []).length, 1, 'the rule is one line, in the session card');
    const m0 = A.renderMore(); ok(/data-goal="4" aria-pressed="true"/.test(m0) && m0.indexOf('Weekly goal') < m0.indexOf('GitHub backup'), 'the goal is set on More, before the backups');
    A.setGoal(5); ok(A.plan().goal === 5 && /data-goal="5" aria-pressed="true"/.test(A.renderMore()) && /1 of 5 this week/.test(A.renderToday()), 'changing it there changes Today'); }
  // voice only
  A.setS({}); A.setUs({ cur: '1.1' }); A.useAdd('lesson:1.1', 359); ok(!rec().s.length, 'under six lesson minutes: Voice not ticked');
  A.useAdd('lesson:1.1', 1); eq(rec().s.join(), 'voice', 'six minutes in lessons ticks Voice');
  A.useAdd('lesson:1.2', 240); ok(A.dayDone(rec()) && A.dayCounts(rec()), 'ten minutes of singing alone finishes the day');
  eq(A.earsOnlyRun(A.plan(), t), 0, 'and is not an ears-only day');
  A.setS({}); A.useAdd('deg', 200); A.useAdd('lesson:1.1', 200); ok(!rec().s.length, 'drill minutes do not count toward the six for Voice');
  // a drill opened with an old lesson id still set must not tick Voice
  A.setS({}); A.setUs({ cur: '1.1' }); A.useAdd('deg', 600); eq(rec().s.join(), 'mins', 'drill minutes never tick Voice'); A.setUs({ cur: null });
  // what counted before still counts, the same way
  ok(A.dayDone({ s: ['walk'], n: 2 }) && A.dayDone({ s: ['ears', 'voice'], n: 2 }) && A.dayCounts({ s: ['ears'], n: 2 }) && !A.dayDone({ s: ['ears'], n: 2 }) && !A.dayCounts({ s: ['voice'], n: 2 }), 'old days read exactly as before');
  ok(!A.dayComplete({ s: ['mins'], n: 2 }), 'the offer to grow to 15 still needs ears + voice days');
  A.setS({}); A.plan().mins = 15; A.useAdd('deg', 899); ok(!A.dayDone(rec()) && /14 of 15 min today/.test(A.renderToday()), 'on 15 minutes the target is 15'); A.useAdd('deg', 1); ok(A.dayDone(rec()), '…and 15 finishes it');
  A.setS({}); A.planTick('ears'); A.useAdd('deg', 180); eq(A.todoItems(A.plan(), t).map((x) => /so far/.test(x.sub)).join(), 'false,true', 'home rows: the minutes sit on the next open row');
  ok(A.todoItems(A.plan(), t).every((x) => x.sub.length <= 80), 'subs stay within 80 characters');
  // idle
  const M = 60000, n = 100 * M; A.setUs({ drone: [], voice: 0, tap: n });
  ok(!A.useIdle(n + 3 * M) && A.useIdle(n + 3 * M + 1), 'no tap, no voice: pauses after 3 minutes');
  A.setUs({ voice: n + 12 * M }); ok(!A.useIdle(n + 14 * M), 'singing without a tap keeps it running');
  A.setUs({ voice: n + 20 * M }); ok(!A.useIdle(n + 20 * M) && A.useIdle(n + 20 * M + 1), 'never past 20 minutes without a tap, voice or not');
  A.setUs({ voice: 0, drone: [1] }); ok(!A.useIdle(n + 9 * M) && A.useIdle(n + 10 * M + 1), 'the drone keeps it running for 10 minutes'); A.setUs({ drone: [] });
  // the clock itself
  let c = n; Date.now = () => c; A.setS({}); A.setUs({ scr: 'deg', tap: c, tick: c });
  for (let i = 0; i < 60; i++) { c += 1000; A.useClock(); } eq(A.useSecs(t), 60, 'one minute on a drill = one minute');
  c += 100000; A.useClock(); eq(A.useSecs(t), 63, 'a long gap (phone asleep) adds 3 seconds at most');
  sandbox.document.hidden = true; c += 1000; A.useClock(); eq(A.useSecs(t), 63, 'nothing while the app is off screen'); sandbox.document.hidden = false;
  c += 200000; A.setUs({ tick: c }); c += 1000; A.useClock(); eq(A.useSecs(t), 63, 'nothing once nobody is there');
  // walking track: heard time once, never the screen clock as well
  const a = { currentTime: 0, duration: 600, pause() {} }; A.setS({}); A.setLs(a, true); A.setUs({ scr: 'walk', tap: c, tick: c, play: [0, c] });
  for (let i = 0; i < 100; i++) { c += 1000; a.currentTime += 1; A.useClock(); A.lsHeard(); } eq(A.useSecs(t), 100, 'the track on screen counts once, not twice');
  c += 200000; a.currentTime += 200; A.lsHeard(); eq(A.useSecs(t), 300, 'time heard with the phone locked arrives on return');
  c += 1000; a.currentTime += 250; A.lsHeard(); eq(A.useSecs(t), 301.5, 'skipping ahead earns nothing');
  A.lsHeard(true); c += 50000; a.currentTime += 50; A.lsHeard(); eq(A.useSecs(t), 301.5, 'paused: nothing');
  A.setLs(null, false); A.setUs({ scr: '', play: [0, 0] }); Date.now = now0; A.setS(saved);
}
console.log('\n▸ Visit log: where the time goes, for the monthly review');
{
  const saved = A.getS(), t = A.todayStr(); A.setS({}); A.useStart(); let v = A.useVisit();
  ok(v.at === A.getUs().at && v.d === t && v.lesson === '1.1' && v.step === 1 && v.runs === 0 && A.useStore().visits.length === 1, 'an open logs the time, day, lesson and ladder step');
  A.useAdd('today', 5); A.useAdd('lesson:1.1', 7.25); A.useAdd('lesson:1.1', 1); eq(JSON.stringify(v.t), '{"today":5,"lesson:1.1":8.3}', 'seconds per screen');
  A.markDayActive(); A.markDayActive(true); A.togglePlanStep('ears'); eq(v.runs, 1, 'scored attempts count as runs; hand ticks do not');
  v.d = '2026-01-01'; A.useAdd('deg', 1); ok(A.useStore().visits.length === 2 && A.useVisit().d === t, 'past midnight: a new entry');
  for (let i = 0; i < 1010; i++) A.useStart(); eq(A.useStore().visits.length, 1000, 'capped at 1,000 visits');
  A.openDegTest(); eq(A.usePlace(), 'deg', 'a drill names itself'); A.openCheck(); eq(A.usePlace(), 'check', 'the ear check too');
  A.closeDetail(); ok(!A.useCounts(A.usePlace()), 'closing it stops the practice clock');
  A.setS({}); A.openLesson('1.1'); eq(A.usePlace(), 'lesson:1.1', 'and a lesson'); A.closeDetail(); A.setUs({ cur: null });
  ['Bench', 'EarTest', 'DegTest', 'Check', 'ChordTest', 'VoiceX', 'Quick', 'Listen'].forEach((f) => { const i = js.indexOf('function open' + f + '()'), b = js.slice(i, i + 900), m = b.match(/usScr='(\w+)'/); ok(m && A.useCounts(m[1]), 'open' + f + ' names a screen that counts'); });
  // merge
  const x = { secs: { '2026-12-30': 300, '2026-12-29': 50 }, visits: [{ at: 'b', d: '2026-12-30', t: { deg: 9 } }] }, y = { secs: { '2026-12-30': 200, '2026-12-28': 700, bad: 9 }, visits: [{ at: 'a', d: '2026-12-28', t: {} }, { at: 'b', d: '2026-12-30', t: { deg: 4 } }, null, 7] };
  const m = A.mergeLessons({ __use: x }, { __use: y }).__use;
  eq(JSON.stringify(m.secs), '{"2026-12-30":300,"2026-12-29":50,"2026-12-28":700}', 'restore: the higher minutes for each day, never the sum');
  ok(m.visits.map((q) => q.at).join() === 'a,b' && m.visits[1].t.deg === 9, 'restore: visits joined in time order, this phone’s copy kept');
  eq(JSON.stringify(A.mergeUse(m, y)), JSON.stringify(m), 'the same copy again adds nothing');
  ok(A.mergeLessons({}, { __use: y }).__use.visits.length === 2 && A.mergeLessons({ __use: x }, { __use: 'x' }).__use === x, 'a wiped phone gets it back; a damaged one changes nothing');
  const td = JSON.stringify(A.todoData()); ok(!/visits|secs/.test(td), 'the log never goes into todo.json');
  A.setS(saved);
}

/* ================================================================ */
/*  SUMMARY                                                          */
/* ================================================================ */
mergeTests();
ghTests().catch((e) => { fail++; fails.push('GitHub tests threw: ' + (e && e.stack || e)); }).then(() => {
console.log('\n' + '─'.repeat(48));
if (fail === 0) {
  console.log('✓ ALL GREEN — ' + pass + ' assertions passed');
  process.exit(0);
} else {
  console.log('✗ ' + fail + ' FAILED, ' + pass + ' passed');
  console.log('\nFailures:');
  fails.forEach((f) => console.log('  · ' + f));
  process.exit(1);
}
});
