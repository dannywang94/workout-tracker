const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const WINS = [];
test.after(() => WINS.forEach(w => w.close()));
class JD extends JSDOM { constructor(...a) { super(...a); WINS.push(this.window); } }
const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

// Fake <audio> that the test drives; fake clock; optional fake speech for the fallback.
function open(storage, { fileOk = true, speech = false, playFails = false, errorOnPlay = false } = {}) {
  const errors = [], spoken = [], audios = [];
  let now = 1_000_000;
  const dom = new JD(HTML, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/',
    beforeParse(win) {
      win.addEventListener('error', e => errors.push(e.message));
      win.Date.now = () => now;
      win.fetch = () => fileOk ? Promise.resolve({ ok: true }) : Promise.reject(new Error('offline'));
      win.Audio = function (src) {
        const L = {}; this.src = src; this.currentTime = 0; this.paused = true; this.ended = false; this.calls = [];
        this.addEventListener = (n, f) => (L[n] = L[n] || []).push(f);
        this.emit = n => (L[n] || []).forEach(f => f());
        this.play = () => { this.calls.push('play'); this.paused = false; if (errorOnPlay) setTimeout(() => this.emit('error')); return playFails ? Promise.reject(new Error('blocked')) : Promise.resolve(); };
        this.pause = () => { this.calls.push('pause'); this.paused = true; };
        audios.push(this);
      };
      if (speech) {
        win.SpeechSynthesisUtterance = function (t) { this.text = t; };
        win.speechSynthesis = { speak: u => spoken.push(u.text), cancel() {}, getVoices: () => [], addEventListener() {} };
      }
      if (storage) win.localStorage.setItem('workout-tracker', storage);
    } });
  const w = dom.window, d = w.document;
  const tick = () => w.hoopsTick();
  const settle = () => new Promise(r => setTimeout(r, 5));
  return { w, d, errors, spoken, audios, tick, settle };
}
const click = (d, sel) => { const el = d.querySelector(sel); assert.ok(el, 'missing ' + sel); el.click(); };
async function ready(env) { click(env.d, '[data-a=tab][data-v=hoops]'); await env.settle(); env.d.querySelector('[data-a=tab][data-v=history]').click(); click(env.d, '[data-a=tab][data-v=hoops]'); }

test('the recorded session file ships with the app and is about 24:45 long', () => {
  const f = path.join(__dirname, '..', 'hoops-opening-night.mp3');
  assert.ok(fs.existsSync(f));
  const kb = fs.statSync(f).size / 1024;
  assert.ok(kb > 8000 && kb < 20000, 'size ' + kb);
});

test('with the file available: recorded mode, no phone voice, no voice picker or Test voice', async () => {
  const env = open();
  await ready(env);
  assert.ok(!env.d.querySelector('[data-a=hp-test]'));
  assert.ok(!env.d.getElementById('hvoice'));
  assert.match(env.d.getElementById('main').textContent, /Recorded coach with the music built in/);
  click(env.d, '[data-a=hp-start]');
  assert.strictEqual(env.audios.length, 1);
  assert.match(env.audios[0].src, /hoops-opening-night\.mp3$/);
  assert.deepStrictEqual(env.audios[0].calls, ['play']);
  assert.strictEqual(env.spoken.length, 0);
  assert.match(env.d.getElementById('h-name').textContent, /Intro/);
  assert.deepStrictEqual(env.errors, []);
});

test('the screen follows the audio position, not the wall clock', async () => {
  const env = open(); await ready(env); click(env.d, '[data-a=hp-start]');
  const a = env.audios[0];
  a.currentTime = 300; env.tick();
  assert.match(env.d.getElementById('h-name').textContent, /The Ladder/);
  assert.strictEqual(env.d.getElementById('h-left').textContent, '4:45');
  a.currentTime = 1200; env.tick();
  assert.match(env.d.getElementById('h-name').textContent, /The Game Winner/);
});

test('pause and resume control the audio; skip jumps to the next block', async () => {
  const env = open(); await ready(env); click(env.d, '[data-a=hp-start]');
  const a = env.audios[0]; a.currentTime = 10;
  click(env.d, '[data-a=hp-pause]');
  assert.ok(a.paused); assert.match(env.d.querySelector('[data-a=hp-pause]').textContent, /Resume/);
  click(env.d, '[data-a=hp-pause]');
  assert.ok(!a.paused); assert.match(env.d.querySelector('[data-a=hp-pause]').textContent, /Pause/);
  click(env.d, '[data-a=hp-skip]');
  assert.strictEqual(a.currentTime, 45);
  env.tick();
  assert.match(env.d.getElementById('h-name').textContent, /ball handling/);
  a.currentTime = 1400; click(env.d, '[data-a=hp-skip]'); // last block: skip ends the session
  assert.ok(env.d.querySelector('[data-a=hp-save]'));
});

test('an interruption outside the app (earbud pause, a call) shows as Resume', async () => {
  const env = open(); await ready(env); click(env.d, '[data-a=hp-start]');
  const a = env.audios[0]; a.currentTime = 100; a.paused = true; a.emit('pause');
  assert.match(env.d.querySelector('[data-a=hp-pause]').textContent, /Resume/);
  a.paused = false; a.emit('play');
  assert.match(env.d.querySelector('[data-a=hp-pause]').textContent, /Pause/);
});

test('audio finishing brings up the results; picks save and survive a reload', async () => {
  const env = open(); await ready(env); click(env.d, '[data-a=hp-start]');
  const a = env.audios[0]; a.currentTime = 1485; a.ended = true; a.emit('ended');
  assert.match(env.d.getElementById('main').textContent, /Nice work/);
  click(env.d, '[data-a=hp-pick][data-k=ladder][data-v="4"]');
  click(env.d, '[data-a=hp-pick][data-k=winners][data-v="6"]');
  click(env.d, '[data-a=hp-save]');
  const saved = JSON.parse(env.w.localStorage.getItem('workout-tracker')).hoops;
  assert.strictEqual(saved.length, 1);
  assert.strictEqual(saved[0].ladder, 4); assert.strictEqual(saved[0].winners, 6); assert.strictEqual(saved[0].pressure, null);
  assert.strictEqual(saved[0].full, true);
  assert.deepStrictEqual(a.calls.filter(c => c === 'pause').length >= 1, true);
});

test('ending early (double tap) stops the audio and records a partial session', async () => {
  const env = open(); await ready(env); click(env.d, '[data-a=hp-start]');
  const a = env.audios[0]; a.currentTime = 400; env.tick();
  click(env.d, '[data-a=hp-end]'); assert.ok(!a.paused);
  click(env.d, '[data-a=hp-end]');
  assert.ok(a.paused);
  assert.match(env.d.getElementById('main').textContent, /Session ended/);
  click(env.d, '[data-a=hp-save]');
  const saved = JSON.parse(env.w.localStorage.getItem('workout-tracker')).hoops;
  assert.strictEqual(saved[0].full, false);
});

test('file blocked or fails to load: falls back to the phone voice when there is one', async () => {
  const env = open(null, { speech: true, errorOnPlay: true }); await ready(env); click(env.d, '[data-a=hp-start]');
  await env.settle();
  assert.match(env.spoken[0] || '', /Welcome to opening night/);
  assert.ok(env.audios[0].paused);
  assert.match(env.d.getElementById('h-name').textContent, /Intro/);
});

test('autoplay refused: also falls back, and with no speech at all it says so', async () => {
  const env = open(null, { speech: false, playFails: true }); await ready(env); click(env.d, '[data-a=hp-start]');
  await env.settle();
  assert.match(env.d.getElementById('main').textContent, /could not be loaded/);
  assert.ok(env.d.querySelector('[data-a=hp-start]').disabled);
});

test('file missing (offline, not deployed): phone-voice mode shows as before', async () => {
  const env = open(null, { fileOk: false, speech: true }); await ready(env); await env.settle();
  env.d.querySelector('[data-a=tab][data-v=history]').click(); click(env.d, '[data-a=tab][data-v=hoops]');
  assert.ok(env.d.querySelector('[data-a=hp-test]'));
  click(env.d, '[data-a=hp-start]');
  assert.strictEqual(env.audios.length, 0);
  assert.match(env.spoken[0], /Welcome to opening night/);
});

test('a saved session shows as last time next visit and the data key is kept', async () => {
  const env = open(); await ready(env); click(env.d, '[data-a=hp-start]');
  const a = env.audios[0]; a.currentTime = 1485; a.ended = true; a.emit('ended');
  click(env.d, '[data-a=hp-pick][data-k=ladder][data-v="3"]'); click(env.d, '[data-a=hp-save]');
  const stored = env.w.localStorage.getItem('workout-tracker');
  const env2 = open(stored); await ready(env2);
  assert.match(env2.d.getElementById('main').textContent, /Last time/);
  assert.strictEqual(JSON.parse(env2.w.localStorage.getItem('workout-tracker')).hoops[0].ladder, 3);
});

test('the deploy workflow publishes the session audio file', () => {
  const wf = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'deploy.yml'), 'utf8');
  assert.match(wf, /cp -r [^\n]*hoops-\*\.mp3/);
});

// ---- calories: effort score, body weight, Apple Watch calibration, History
async function finish(env) {
  await ready(env); click(env.d, '[data-a=hp-start]');
  const a = env.audios[0]; a.currentTime = 1485; a.ended = true; a.emit('ended');
}
const kcalOn = env => +env.d.getElementById('main').textContent.match(/about (\d+) kcal/)[1];

test('results ask how hard it was; effort changes the calorie estimate', async () => {
  const env = open(); await finish(env);
  const bw = JSON.parse(env.w.localStorage.getItem('workout-tracker')).bw;
  const kg = bw / 2.2046, hrs = 25 / 60;
  assert.match(env.d.getElementById('main').textContent, /How hard was it/);
  assert.strictEqual(kcalOn(env), Math.round(6.5 * kg * hrs), 'Solid is the default');
  click(env.d, '[data-a=hp-eff][data-v=easy]');
  assert.strictEqual(kcalOn(env), Math.round(5 * kg * hrs));
  click(env.d, '[data-a=hp-eff][data-v=allout]');
  assert.strictEqual(kcalOn(env), Math.round(8 * kg * hrs));
  assert.ok(env.d.querySelector('[data-a=hp-eff][data-v=allout]').classList.contains('on'));
});

test('saving keeps the effort and kcal; Hoops shows in History with totals', async () => {
  const env = open(); await finish(env);
  click(env.d, '[data-a=hp-eff][data-v=allout]');
  const k = kcalOn(env);
  click(env.d, '[data-a=hp-save]');
  const rec = JSON.parse(env.w.localStorage.getItem('workout-tracker')).hoops[0];
  assert.strictEqual(rec.effort, 'allout'); assert.strictEqual(rec.kcal, k); assert.strictEqual(rec.watch, undefined);
  click(env.d, '[data-a=tab][data-v=history]');
  const t = env.d.getElementById('main').textContent;
  assert.match(t, /Hoops · Opening Night · All out/);
  assert.match(t, new RegExp(k + 'kcal'));
  assert.ok(!/Heaviest so far/.test(t));
});

test('Apple Watch reading is saved, shown in History, and calibrates later estimates', async () => {
  const env = open(); await finish(env);
  const est = kcalOn(env);
  env.d.getElementById('hwatch').value = String(est * 2);
  click(env.d, '[data-a=hp-save]');
  const S1 = JSON.parse(env.w.localStorage.getItem('workout-tracker'));
  assert.strictEqual(S1.hoops[0].watch, est * 2);
  assert.deepStrictEqual(S1.cal.map(c => [c.est, c.watch]), [[est, est * 2]]);
  click(env.d, '[data-a=tab][data-v=history]');
  assert.match(env.d.getElementById('main').textContent, new RegExp(est * 2 + ' kcal \\(watch\\)'));
  // next session starts from the calibrated estimate (min 10 min readings count)
  const env2 = open(env.w.localStorage.getItem('workout-tracker')); await finish(env2);
  assert.strictEqual(kcalOn(env2), est * 2);
});

test('a nonsense watch number is ignored', async () => {
  const env = open(); await finish(env);
  env.d.getElementById('hwatch').value = '5';
  click(env.d, '[data-a=hp-save]');
  const S1 = JSON.parse(env.w.localStorage.getItem('workout-tracker'));
  assert.strictEqual(S1.hoops[0].watch, undefined); assert.strictEqual(S1.cal.length, 0);
});

test('older Hoops sessions without effort still show in History and Last time', async () => {
  const env = open(); await finish(env); click(env.d, '[data-a=hp-save]');
  const o = JSON.parse(env.w.localStorage.getItem('workout-tracker'));
  delete o.hoops[0].effort; o.hoops[0].kcal = 150;
  const env2 = open(JSON.stringify(o)); await ready(env2);
  assert.match(env2.d.getElementById('main').textContent, /150 kcal est\./);
  click(env2.d, '[data-a=tab][data-v=history]');
  assert.match(env2.d.getElementById('main').textContent, /Hoops · Opening Night/);
  assert.deepStrictEqual(env2.errors, []);
});
