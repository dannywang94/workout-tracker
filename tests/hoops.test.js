const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const WINS = [];
test.after(() => WINS.forEach(w => w.close()));
class JD extends JSDOM { constructor(...a) { super(...a); WINS.push(this.window); } }
const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

// Fake clock + fake speech so the whole session can be driven without waiting 25 minutes.
function open(storage, { speech = true, voices = [] } = {}) {
  const errors = [], spoken = [], used = [];
  let now = 1_000_000;
  const dom = new JD(HTML, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/',
    beforeParse(win) {
      win.addEventListener('error', e => errors.push(e.message));
      win.Date.now = () => now;
      if (speech) {
        win.SpeechSynthesisUtterance = function (t) { this.text = t; };
        win.speechSynthesis = { speak: u => { spoken.push(u.text); used.push(u); }, cancel() {}, getVoices: () => voices, addEventListener() {} };
      }
      if (storage) win.localStorage.setItem('workout-tracker', storage);
    } });
  const w = dom.window, d = w.document;
  const advance = sec => { now += sec * 1000; w.hoopsTick(); };
  return { w, d, errors, spoken, used, advance };
}
const click = (d, sel) => { const el = d.querySelector(sel); assert.ok(el, 'missing ' + sel); el.click(); };
const toHoops = env => click(env.d, '[data-a=tab][data-v=hoops]');

test('script timeline: ordered, contiguous, ~25 minutes, nothing stage-direction is spoken', () => {
  const env = open();
  const p = env.w.hoopsPlan();
  assert.strictEqual(p.total, 1485);
  p.blocks.reduce((t, b) => { assert.strictEqual(b.t, t); return t + b.len; }, 0);
  assert.deepStrictEqual(p.cues.map(c => c.t), p.cues.map(c => c.t).slice().sort((a, b) => a - b));
  assert.ok(p.cues.every(c => c.t >= 0 && c.t < p.total));
  const said = p.cues.filter(c => c.say).map(c => c.say);
  assert.ok(said.every(t => !/\(beat\)|\[MUSIC|\*\(|\(clap\)/.test(t)));
  assert.strictEqual(p.cues.filter(c => c.say === 'Five').length, 10, 'ten game-winner countdowns');
  assert.strictEqual(p.cues.filter(c => c.buzz).length, 10);
  assert.ok(p.cues.filter(c => c.clap).length >= 4);
  assert.deepStrictEqual(Array.from(p.blocks, b => b.name).slice(2, 5), ['Warm-up: dynamic', 'The Ladder', 'Full Tank Layups']);
});

test('starts with a tap, speaks the intro, never speaks twice for one cue', () => {
  const env = open();
  toHoops(env);
  click(env.d, '[data-a=hp-start]');
  assert.match(env.spoken[0], /Welcome to opening night/);
  assert.match(env.d.getElementById('h-name').textContent, /Intro/);
  env.advance(1); env.advance(1);
  assert.strictEqual(env.spoken.filter(t => /Welcome to opening night/.test(t)).length, 1);
  assert.deepStrictEqual(env.errors, []);
});

test('advances through blocks on the clock and shows time left', () => {
  const env = open();
  toHoops(env); click(env.d, '[data-a=hp-start]');
  env.advance(46);
  assert.match(env.d.getElementById('h-name').textContent, /ball handling/);
  assert.strictEqual(env.d.getElementById('h-left').textContent, '1:59');
  env.advance(240 + 5 - 1);
  assert.match(env.d.getElementById('h-name').textContent, /Ladder/);
  assert.ok(env.spoken.some(t => /make TWO in a row/.test(t)));
});

test('stale cues are skipped after a long stall instead of read out in a pile', () => {
  const env = open();
  toHoops(env); click(env.d, '[data-a=hp-start]');
  const before = env.spoken.length;
  env.advance(700); // phone was locked for ~12 minutes
  assert.ok(env.spoken.length - before <= 3, 'spoke ' + (env.spoken.length - before));
});

test('pause freezes the clock and resume continues', () => {
  const env = open();
  toHoops(env); click(env.d, '[data-a=hp-start]');
  env.advance(10);
  click(env.d, '[data-a=hp-pause]');
  env.advance(600);
  assert.match(env.d.getElementById('h-name').textContent, /Intro/);
  assert.match(env.d.querySelector('[data-a=hp-pause]').textContent, /Resume/);
  click(env.d, '[data-a=hp-pause]');
  env.advance(40);
  assert.match(env.d.getElementById('h-name').textContent, /ball handling/);
});

test('skip block jumps to the next block without speaking the skipped cues', () => {
  const env = open();
  toHoops(env); click(env.d, '[data-a=hp-start]');
  env.advance(50); // inside warm-up 1
  click(env.d, '[data-a=hp-skip]');
  assert.match(env.d.getElementById('h-name').textContent, /dynamic/);
  env.advance(1);
  assert.ok(!env.spoken.some(t => /Crossover whenever I clap/.test(t)));
  assert.ok(env.spoken.some(t => /Ball overhead/.test(t)));
});

test('End needs a second tap so a pocket tap cannot stop the session', () => {
  const env = open();
  toHoops(env); click(env.d, '[data-a=hp-start]');
  click(env.d, '[data-a=hp-end]');
  assert.ok(env.d.getElementById('h-name'), 'still running');
  assert.match(env.d.querySelector('[data-a=hp-end]').textContent, /Tap again/);
  click(env.d, '[data-a=hp-pause]');
  assert.match(env.d.querySelector('[data-a=hp-end]').textContent, /^End$/);
});

test('full session -> pick numbers -> save; existing data untouched and survives reload', () => {
  const old = JSON.stringify({ v: 1, next: 1, feel: 'push', bw: 180, log: [{ day: 0, feel: 'normal', start: 1, end: 2, min: 40, kcal: 300, ex: [] }], cur: null, notes: [{ t: 'keep me', at: 5 }], cal: [], tab: 'today' });
  const env = open(old);
  toHoops(env); click(env.d, '[data-a=hp-start]');
  env.advance(1486);
  assert.match(env.d.querySelector('h1').textContent, /Nice work/);
  assert.ok(env.spoken.some(t => /See you for game two/.test(t)));
  click(env.d, '[data-a=hp-pick][data-k=ladder][data-v="4"]');
  click(env.d, '[data-a=hp-pick][data-k=pressure][data-v="5"]');
  click(env.d, '[data-a=hp-pick][data-k=winners][data-v="6"]');
  click(env.d, '[data-a=hp-save]');
  const saved = JSON.parse(env.w.localStorage.getItem('workout-tracker'));
  assert.strictEqual(saved.hoops.length, 1);
  assert.strictEqual(saved.hoops[0].ladder, 4);
  assert.strictEqual(saved.hoops[0].pressure, 5);
  assert.strictEqual(saved.hoops[0].winners, 6);
  assert.strictEqual(saved.hoops[0].full, true);
  assert.strictEqual(saved.log.length, 1);
  assert.strictEqual(saved.notes[0].t, 'keep me');
  assert.strictEqual(saved.bw, 180);
  // reload: last results show, and next session opens with the ladder callback
  const env2 = open(JSON.stringify(saved));
  toHoops(env2);
  assert.match(env2.d.getElementById('main').textContent, /Last time/);
  click(env2.d, '[data-a=hp-start]');
  env2.advance(37);
  assert.ok(env2.spoken.some(t => /spot 4 on the ladder/.test(t)));
  assert.deepStrictEqual(env.errors.concat(env2.errors), []);
});

test('numbers left blank are saved as blank, not zero', () => {
  const env = open();
  toHoops(env); click(env.d, '[data-a=hp-start]');
  env.advance(1486);
  click(env.d, '[data-a=hp-save]');
  const saved = JSON.parse(env.w.localStorage.getItem('workout-tracker'));
  assert.strictEqual(saved.hoops[0].ladder, null);
  assert.strictEqual(saved.hoops[0].winners, null);
});

test('ending early still offers to log, and Don’t save logs nothing', () => {
  const env = open();
  toHoops(env); click(env.d, '[data-a=hp-start]');
  env.advance(300);
  click(env.d, '[data-a=hp-end]'); click(env.d, '[data-a=hp-end]');
  assert.match(env.d.querySelector('h1').textContent, /Session ended/);
  click(env.d, '[data-a=hp-discard]');
  assert.strictEqual(JSON.parse(env.w.localStorage.getItem('workout-tracker')).hoops.length, 0);
  assert.match(env.d.querySelector('h1').textContent, /Hoops/);
});

test('old saved data without hoops loads cleanly; Today screen unchanged', () => {
  const old = JSON.stringify({ v: 1, next: 0, feel: 'normal', bw: 170, log: [], cur: null, notes: [], cal: [], tab: 'today' });
  const env = open(old);
  assert.match(env.d.querySelector('h1').textContent, /Day 1/);
  assert.strictEqual(env.d.querySelectorAll('nav.tabs button').length, 4);
  toHoops(env);
  assert.match(env.d.querySelector('h1').textContent, /Hoops/);
  assert.deepStrictEqual(env.errors, []);
});

test('a browser that cannot speak shows a message and a disabled Start', () => {
  const env = open(null, { speech: false });
  toHoops(env);
  assert.ok(env.d.querySelector('[data-a=hp-start]').disabled);
  assert.match(env.d.getElementById('main').textContent, /can.t speak/);
  assert.deepStrictEqual(env.errors, []);
});

const V = (name, uri, extra = {}) => Object.assign({ name, voiceURI: uri || name, lang: 'en-US', localService: true }, extra);

test('voice: skips robotic novelty voices and prefers Premium/Enhanced', () => {
  const voices = [V('Eddy', 'com.apple.eloquence.en-US.Eddy'), V('Fred'), V('Samantha'), V('Ava (Premium)', 'com.apple.voice.premium.en-US.Ava'), V('Daniel', 'daniel', { lang: 'en-GB' })];
  const env = open(null, { voices });
  toHoops(env);
  const opts = Array.from(env.d.querySelectorAll('#hvoice option'), o => o.textContent);
  assert.ok(!opts.includes('Eddy') && !opts.includes('Fred'));
  assert.ok(opts.includes('Ava (Premium)'));
  click(env.d, '[data-a=hp-start]');
  assert.strictEqual(env.used[0].voice.name, 'Ava (Premium)');
});

test('voice: a chosen voice is remembered and used', () => {
  const voices = [V('Samantha'), V('Ava (Premium)', 'com.apple.voice.premium.en-US.Ava')];
  const env = open(null, { voices });
  toHoops(env);
  const sel = env.d.getElementById('hvoice');
  sel.value = 'Samantha';
  sel.dispatchEvent(new env.w.Event('change', { bubbles: true }));
  assert.strictEqual(JSON.parse(env.w.localStorage.getItem('workout-tracker')).hoopsVoice, 'Samantha');
  assert.strictEqual(env.used[env.used.length - 1].voice.name, 'Samantha');
  const env2 = open(env.w.localStorage.getItem('workout-tracker'), { voices });
  toHoops(env2); click(env2.d, '[data-a=hp-start]');
  assert.strictEqual(env2.used[0].voice.name, 'Samantha');
});

test('delivery: long lines are spoken a sentence at a time, work blocks are livelier than rests', () => {
  const env = open();
  toHoops(env); click(env.d, '[data-a=hp-start]');
  assert.ok(env.spoken.length > 4);
  assert.ok(env.spoken.every(t => t.length < 200));
  assert.ok(env.used[0].rate > 1 && env.used[0].pitch > 1);
  const p = env.w.hoopsPlan();
  const rest = p.cues.find(c => c.say && /Sixty seconds/.test(c.say)), work = p.cues.find(c => c.say === 'Five');
  assert.ok(work.rp[0] > rest.rp[0]);
});

test('music: asks iOS to mix with other audio and the idle screen explains Spotify', () => {
  const env = open();
  env.w.navigator.audioSession = { type: 'auto' };
  toHoops(env);
  assert.match(env.d.getElementById('main').textContent, /Spotify/);
  click(env.d, '[data-a=hp-start]');
  assert.strictEqual(env.w.navigator.audioSession.type, 'ambient');
});
