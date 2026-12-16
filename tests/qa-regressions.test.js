// Bugs found by tools/qa.js random-click runs. Keep these passing.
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
  return { w: dom.window, d: dom.window.document, errors };
}
const type = (env, sel, v) => { const i = env.d.querySelector(sel); assert.ok(i, sel); i.value = v; i.dispatchEvent(new env.w.Event('input', { bubbles: true })); return i; };

test('an absurd weight is capped and does not crash the plate display', () => {
  const env = open(); env.d.querySelector('[data-a=start]').click();
  const i = type(env, 'input[data-f=w]', '99999999999');
  assert.strictEqual(i.value, '1500');
  assert.deepStrictEqual(env.errors, []);
  assert.match(env.w.plates(5000), /Too heavy/);
});

test('an absurd rep count is capped, so the saved workout still reloads cleanly', () => {
  const env = open(); env.d.querySelector('[data-a=start]').click();
  const i = type(env, 'input[data-f=r]', '100000000000');
  assert.strictEqual(i.value, '999');
  const raw = env.w.localStorage.getItem('workout-tracker');
  const again = open(raw);
  assert.ok(!/Some saved items could not be read/.test(again.d.getElementById('main').textContent));
  assert.strictEqual(again.w.localStorage.getItem('workout-tracker-unreadable'), null);
});

test('typed numbers keep working normally', () => {
  const env = open(); env.d.querySelector('[data-a=start]').click();
  assert.strictEqual(type(env, 'input[data-f=w]', '135').value, '135');
  assert.strictEqual(type(env, 'input[data-f=r]', '8').value, '8');
});

test('odd number typing is cleaned so the saved workout always reloads', () => {
  for (const v of ['1.2.3', '..', '0000000', '.5', '12.', '00135', '8..5']) {
    const env = open(); env.d.querySelector('[data-a=start]').click();
    for (const f of ['w', 'r']) type(env, `input[data-f=${f}]`, v);
    const again = open(env.w.localStorage.getItem('workout-tracker'));
    assert.ok(!/could not be read/.test(again.d.getElementById('main').textContent), 'value ' + v);
    assert.ok(again.d.querySelector('[data-a=finish]') || again.d.querySelector('input[data-f=w]'), 'workout kept for ' + v);
  }
});
