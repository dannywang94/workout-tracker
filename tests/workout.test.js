const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const WINS = [];
test.after(() => WINS.forEach(w => w.close()));
class JD extends JSDOM { constructor(...a) { super(...a); WINS.push(this.window); } }
const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function open(storage) {
  const errors = [];
  const dom = new JD(HTML, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/',
    beforeParse(win) { win.addEventListener('error', e => errors.push(e.message)); if (storage) win.localStorage.setItem('workout-tracker', storage); } });
  return { dom, w: dom.window, d: dom.window.document, errors };
}
const click = (d, sel) => { const el = d.querySelector(sel); assert.ok(el, 'missing ' + sel); el.click(); };
function doWorkout(env, weight) {
  const { d, w } = env;
  click(d, '[data-a=start]');
  d.querySelectorAll('input[data-f=w]').forEach(i => { i.value = String(weight); i.dispatchEvent(new w.Event('input', { bubbles: true })); });
  while (true) {
    const b = [...d.querySelectorAll('[data-a=done]')].find(x => x.getAttribute('aria-pressed') === 'false');
    if (!b) break; b.click();
  }
  click(d, '[data-a=finish]');
  click(d, '[data-a=home]');
}

test('full workout logs and alternates days', () => {
  const env = open();
  assert.match(env.d.querySelector('h1').textContent, /Day 1/);
  doWorkout(env, 50);
  assert.match(env.d.querySelector('h1').textContent, /Day 2/);
  const saved = JSON.parse(env.w.localStorage.getItem('workout-tracker'));
  assert.strictEqual(saved.log.length, 1);
  assert.deepStrictEqual(env.errors, []);
});

test('suggests +5 lb after hitting top of rep range', () => {
  const env = open();
  doWorkout(env, 50);
  click(env.d, '[data-a=swapday]');
  click(env.d, '[data-a=start]');
  assert.strictEqual(env.d.querySelector('input[data-f=w]').value, '55');
  assert.match(env.d.querySelector('.tip').textContent, /55 lb/);
});

test('recover uses easier versions with 2 sets', () => {
  const env = open();
  click(env.d, '[data-a=feel][data-v=recover]');
  click(env.d, '[data-a=start]');
  assert.strictEqual(env.d.querySelector('.ex h2').textContent, 'Dumbbell floor press');
  assert.strictEqual(env.d.querySelector('.ex').querySelectorAll('[data-a=done]').length, 2);
});

test('data survives reload', () => {
  const env = open();
  doWorkout(env, 40);
  const stored = env.w.localStorage.getItem('workout-tracker');
  const env2 = open(stored);
  click(env2.d, '[data-a=tab][data-v=history]');
  assert.match(env2.d.getElementById('main').textContent, /1workouts/);
});
