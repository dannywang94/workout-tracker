const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const WINS = [];
test.after(() => WINS.forEach(w => w.close()));
class JD extends JSDOM { constructor(...a) { super(...a); WINS.push(this.window); } }
const ROOT = path.join(__dirname, '..');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

function open(storage, { rec } = {}) {
  const errors = [], audios = [], sessionTypes = [];
  const dom = new JD(HTML, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/',
    beforeParse(win) {
      win.addEventListener('error', e => errors.push(e.message));
      win.fetch = () => Promise.resolve({ ok: true });
      Object.defineProperty(win.navigator, 'audioSession', { value: { set type(v) { sessionTypes.push(v); } }, configurable: true });
      win.Audio = function (src) {
        const L = {}; this.src = src; this.currentTime = 0; this.paused = true; this.ended = false; this.calls = [];
        this.addEventListener = (n, f) => (L[n] = L[n] || []).push(f); this.fire = n => (L[n] || []).forEach(f => f());
        this.play = () => { this.calls.push('play'); this.paused = false; return Promise.resolve(); };
        this.pause = () => { this.calls.push('pause'); this.paused = true; };
        audios.push(this);
      };
      if (rec) win.webkitSpeechRecognition = rec;
      if (storage) win.localStorage.setItem('workout-tracker', storage);
    } });
  const w = dom.window, d = w.document;
  return { w, d, errors, audios, sessionTypes, tick: () => w.hoopsTick(), settle: () => new Promise(r => setTimeout(r, 5)) };
}
const click = (d, sel) => { const el = d.querySelector(sel); assert.ok(el, 'missing ' + sel); el.click(); };
async function ready(env) { click(env.d, '[data-a=tab][data-v=hoops]'); await env.settle(); env.d.querySelector('[data-a=tab][data-v=history]').click(); click(env.d, '[data-a=tab][data-v=hoops]'); }
const S = env => JSON.parse(env.w.localStorage.getItem('workout-tracker'));
const withHoops = (hoops, extra) => JSON.stringify(Object.assign({ v: 1, log: [], hoops }, extra || {}));

test('every session audio file referenced by the app ships in the repo', () => {
  const m = HTML.match(/files:\{[^}]*\}/g);
  assert.ok(m && m.length === 3);
  const names = new Set(m.join(' ').match(/hoops-[a-z0-9-]+\.mp3/g));
  assert.strictEqual(names.size, 8);
  for (const n of names) assert.ok(fs.existsSync(path.join(ROOT, n)), 'missing ' + n);
  for (let i = 1; i <= 5; i++) assert.ok(fs.existsSync(path.join(ROOT, `hoops-recap-${i}.mp3`)), 'recap ' + i);
});

test('parseScores understands spoken and digit scores in either order', () => {
  const env = open(); const p = (t, r) => JSON.parse(JSON.stringify(env.w.parseScores(t, r || ['ladder', 'pressure', 'winners'])));
  assert.deepStrictEqual(p('ladder 4 pressure 6 winners 3'), { ladder: 4, pressure: 6, winners: 3 });
  assert.deepStrictEqual(p('Ladder four, pressure six, game winners three'), { ladder: 4, pressure: 6, winners: 3 });
  assert.deepStrictEqual(p('4 on the ladder'), { ladder: 4 });
  assert.deepStrictEqual(p('ladder spot 2 and pressure score 5'), { ladder: 2, pressure: 5 });
  assert.deepStrictEqual(p('winners ten'), { winners: 10 });
  assert.deepStrictEqual(p('ladder 9 pressure 12'), {});
  assert.deepStrictEqual(p('hello there'), {});
  assert.deepStrictEqual(p(null), {});
  assert.deepStrictEqual(p('ladder 4 pressure 6', ['ladder', 'winners']), { ladder: 4 });
});

test('the picker lists three sessions and remembers the choice; Quick 10 runs its own file and blocks', async () => {
  const env = open(); await ready(env);
  const txt = () => env.d.getElementById('main').textContent;
  assert.match(txt(), /Opening Night/); assert.match(txt(), /Quick 10/); assert.match(txt(), /Game 7/);
  click(env.d, '[data-a=hp-sess][data-v=q10]');
  assert.match(txt(), /Start Quick 10/);
  assert.strictEqual(env.d.querySelectorAll('[data-a=hp-mode]').length, 2);
  click(env.d, '[data-a=hp-start]');
  assert.match(env.audios[0].src, /hoops-q10\.mp3$/);
  assert.match(env.d.getElementById('h-name').textContent, /Intro/);
  env.audios[0].currentTime = 200; env.tick();
  assert.match(env.d.getElementById('h-name').textContent, /The Ladder/);
  assert.strictEqual(env.d.getElementById('h-total').textContent, '7:25 left in total');
  assert.strictEqual(S(env).hoopsSess, 'q10');
});

test('Game 7 plays its story file and names its quarters', async () => {
  const env = open(); await ready(env);
  click(env.d, '[data-a=hp-sess][data-v=g7]'); click(env.d, '[data-a=hp-start]');
  assert.match(env.audios[0].src, /hoops-g7\.mp3$/);
  env.audios[0].currentTime = 500; env.tick();
  assert.match(env.d.getElementById('h-name').textContent, /Fourth quarter/);
});

test('sound options pick the right file and audio session; Light and Beeps exist for Opening Night only', async () => {
  const env = open(); await ready(env);
  assert.strictEqual(env.d.querySelectorAll('[data-a=hp-mode]').length, 4);
  click(env.d, '[data-a=hp-mode][data-v=own]'); click(env.d, '[data-a=hp-start]');
  assert.match(env.audios[0].src, /hoops-on-voice\.mp3$/);
  assert.strictEqual(env.sessionTypes[env.sessionTypes.length - 1], 'playback');
  const e4 = open(); await ready(e4);
  click(e4.d, '[data-a=hp-mode][data-v=own]'); click(e4.d, '[data-a=hp-mix][data-v=mix]'); click(e4.d, '[data-a=hp-start]');
  assert.strictEqual(e4.sessionTypes[e4.sessionTypes.length - 1], 'ambient');
  assert.strictEqual(S(e4).hoopsMix, 'mix');
  const e2 = open(); await ready(e2);
  click(e2.d, '[data-a=hp-mode][data-v=light]'); click(e2.d, '[data-a=hp-start]');
  assert.match(e2.audios[0].src, /hoops-on-light\.mp3$/);
  assert.strictEqual(e2.sessionTypes[e2.sessionTypes.length - 1], 'playback');
  const e3 = open(); await ready(e3);
  click(e3.d, '[data-a=hp-mode][data-v=beeps]'); click(e3.d, '[data-a=hp-start]');
  assert.match(e3.audios[0].src, /hoops-on-beeps\.mp3$/);
});

test('a saved mode that a session does not offer falls back to the full track', async () => {
  const env = open(withHoops([], { hoopsSess: 'q10', hoopsMode: 'beeps' })); await ready(env);
  click(env.d, '[data-a=hp-start]');
  assert.match(env.audios[0].src, /hoops-q10\.mp3$/);
});

test('spoken recap of last time plays once around 0:33 in Opening Night', async () => {
  const env = open(withHoops([{ id: 'opening-night', at: 5, min: 25, kcal: 200, full: true, ladder: 3 }])); await ready(env);
  click(env.d, '[data-a=hp-start]');
  env.audios[0].currentTime = 20; env.tick();
  assert.strictEqual(env.audios.length, 1);
  env.audios[0].currentTime = 34; env.tick(); env.tick();
  assert.strictEqual(env.audios.length, 2);
  assert.match(env.audios[1].src, /hoops-recap-3\.mp3$/);
  env.audios[0].currentTime = 36; env.tick();
  assert.strictEqual(env.audios.length, 2);
});

test('no recap on a first session or in other sessions', async () => {
  const env = open(); await ready(env); click(env.d, '[data-a=hp-start]');
  env.audios[0].currentTime = 34; env.tick();
  assert.strictEqual(env.audios.length, 1);
  const e2 = open(withHoops([{ id: 'opening-night', at: 5, min: 25, kcal: 200, full: true, ladder: 3 }])); await ready(e2);
  click(e2.d, '[data-a=hp-sess][data-v=q10]'); click(e2.d, '[data-a=hp-start]');
  e2.audios[0].currentTime = 34; e2.tick();
  assert.strictEqual(e2.audios.length, 1);
});

test('pausing also pauses the recap', async () => {
  const env = open(withHoops([{ id: 'opening-night', at: 5, min: 25, kcal: 200, full: true, ladder: 2 }])); await ready(env);
  click(env.d, '[data-a=hp-start]');
  env.audios[0].currentTime = 34; env.tick();
  env.audios[1].currentTime = 1;
  click(env.d, '[data-a=hp-pause]');
  assert.ok(env.audios[1].calls.includes('pause'));
});

class FakeRec {
  constructor() { FakeRec.last = this; }
  start() { FakeRec.started = (FakeRec.started || 0) + 1; }
  stop() {} abort() {}
}
async function finish(env) {
  click(env.d, '[data-a=hp-start]'); env.audios[0].currentTime = 700; env.tick();
  click(env.d, '[data-a=hp-end]'); click(env.d, '[data-a=hp-end]');
}

test('results: Say your scores fills the chips from what the mic hears', async () => {
  FakeRec.started = 0;
  const env = open(null, { rec: FakeRec }); await ready(env); await finish(env);
  click(env.d, '[data-a=hp-say]');
  assert.strictEqual(FakeRec.started, 1);
  FakeRec.last.onresult({ results: [[{ transcript: 'ladder four pressure six winners 3' }]] });
  const on = [...env.d.querySelectorAll('[data-a=hp-pick][aria-pressed=true]')].map(b => b.dataset.k + b.dataset.v).sort();
  assert.deepStrictEqual(on, ['ladder4', 'pressure6', 'winners3']);
  assert.match(env.d.getElementById('main').textContent, /Heard: ladder spot 4, pressure score 6, game-winners 3/);
  click(env.d, '[data-a=hp-save]');
  const rec = S(env).hoops[0];
  assert.strictEqual(rec.ladder, 4); assert.strictEqual(rec.pressure, 6); assert.strictEqual(rec.winners, 3);
  assert.strictEqual(rec.id, 'opening-night');
  assert.deepStrictEqual(env.errors, []);
});

test('results: nothing understood, blocked mic and missing mic all leave the chips usable', async () => {
  const env = open(null, { rec: FakeRec }); await ready(env); await finish(env);
  click(env.d, '[data-a=hp-say]');
  FakeRec.last.onresult({ results: [[{ transcript: 'blah blah' }]] });
  assert.match(env.d.getElementById('main').textContent, /Did not catch numbers/);
  click(env.d, '[data-a=hp-say]');
  FakeRec.last.onerror({ error: 'not-allowed' });
  assert.match(env.d.getElementById('main').textContent, /microphone is blocked/);
  click(env.d, '[data-a=hp-pick][data-k=ladder][data-v=2]');
  assert.ok(env.d.querySelector('[data-a=hp-pick][data-k=ladder][data-v="2"][aria-pressed=true]'));
  const e2 = open(); await ready(e2); await finish(e2);
  click(e2.d, '[data-a=hp-say]');
  assert.match(e2.d.getElementById('main').textContent, /not available in this browser/);
  assert.deepStrictEqual(e2.errors, []);
});

test('Quick 10 results only ask for ladder and game-winners and save under its own id', async () => {
  const env = open(null, { rec: FakeRec }); await ready(env);
  click(env.d, '[data-a=hp-sess][data-v=q10]'); click(env.d, '[data-a=hp-start]');
  env.audios[0].currentTime = 640; env.tick(); click(env.d, '[data-a=hp-end]'); click(env.d, '[data-a=hp-end]');
  const ks = new Set([...env.d.querySelectorAll('[data-a=hp-pick]')].map(b => b.dataset.k));
  assert.deepStrictEqual([...ks].sort(), ['ladder', 'winners']);
  click(env.d, '[data-a=hp-say]');
  FakeRec.last.onresult({ results: [[{ transcript: 'ladder 5 pressure 6 winners 7' }]] });
  click(env.d, '[data-a=hp-save]');
  const rec = S(env).hoops[0];
  assert.strictEqual(rec.id, 'quick-10'); assert.strictEqual(rec.ladder, 5); assert.strictEqual(rec.winners, 7);
  assert.ok(rec.pressure == null);
});

test('history names each session and the Hoops tab shows a trend per session', async () => {
  const rows = [1, 2, 3].map(i => ({ id: 'quick-10', at: i * 1e9, min: 11, kcal: 90, full: true, ladder: i, winners: i + 4 }))
    .concat([{ id: 'game-7', at: 5e9, min: 16, kcal: 130, full: true, ladder: 2, pressure: 4, winners: 1 }, { at: 6e9, min: 25, kcal: 200, full: true, ladder: 5 }]);
  const env = open(withHoops(rows)); await ready(env);
  click(env.d, '[data-a=hp-sess][data-v=q10]');
  const t = env.d.getElementById('main').textContent;
  assert.match(t, /Your trend/); assert.match(t, /1 → 2 → 3/); assert.match(t, /5 → 6 → 7/);
  click(env.d, '[data-a=tab][data-v=history]');
  const h = env.d.getElementById('main').textContent;
  assert.match(h, /Hoops · Quick 10/); assert.match(h, /Hoops · Game 7/); assert.match(h, /Hoops · Opening Night/);
});

test('hostile or unknown session ids and modes in saved data are dropped, not trusted', async () => {
  const env = open(withHoops([{ id: '<img src=x onerror=1>', at: 1, min: 5, kcal: 1, full: true }, { id: 'quick-10', at: 2, min: 11, kcal: 50, full: true }],
    { hoopsSess: '__proto__', hoopsMode: 'x', hoopsMix: 'x' }));
  await ready(env);
  const s = S(env);
  assert.strictEqual(s.hoops.length, 1);
  assert.strictEqual(s.hoopsSess, undefined); assert.strictEqual(s.hoopsMode, undefined); assert.strictEqual(s.hoopsMix, undefined);
  assert.match(env.d.getElementById('main').textContent, /Start Opening Night/);
  assert.deepStrictEqual(env.errors, []);
});


test('no spoken recap while the screen is locked (a second audio can disturb the background session)', async () => {
  const env = open(withHoops([{ id: 'opening-night', at: 5, min: 25, kcal: 200, full: true, ladder: 3 }])); await ready(env);
  click(env.d, '[data-a=hp-start]');
  Object.defineProperty(env.d, 'visibilityState', { value: 'hidden', configurable: true });
  env.audios[0].currentTime = 34; env.tick(); env.tick();
  assert.strictEqual(env.audios.length, 1);
});

test('lock-screen test plays a short track and logs what the system did', async () => {
  const env = open(); await ready(env);
  click(env.d, '[data-a=hp-lt]');
  assert.match(env.audios[0].src, /hoops-q10\.mp3$/);
  env.audios[0].fire('pause');
  assert.match(env.d.getElementById('main').textContent, /pause at 0s, screen visible/);
  click(env.d, '[data-a=hp-lt]');
  assert.ok(env.audios[0].calls.includes('pause'));
  assert.match(env.d.getElementById('main').textContent, /test stopped/);
  assert.deepStrictEqual(env.errors, []);
});
