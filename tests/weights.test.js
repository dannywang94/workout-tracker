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
const q = (d, s) => { const el = d.querySelector(s); assert.ok(el, 'missing ' + s); return el; };
const bench = d => d.querySelectorAll('.ex')[0];
const weights = ex => [...ex.querySelectorAll('input[data-f=w]')].map(i => i.value);

test('first time: weight blank, Done is blocked and chips flash', () => {
  const { d, errors } = open();
  q(d, '[data-a=start]').click();
  assert.deepStrictEqual(weights(bench(d)), ['', '', '']);
  bench(d).querySelector('[data-a=done]').click();
  assert.strictEqual(bench(d).querySelector('[data-a=done]').getAttribute('aria-pressed'), 'false');
  assert.ok(bench(d).querySelector('.chips.flash'));
  assert.ok(bench(d).querySelector('.wchip.mid[data-v="95"]'), 'bench chips centre on 95 first time');
  assert.deepStrictEqual(errors, []);
});

test('chip fills current and later sets, shows plate math', () => {
  const { d } = open();
  q(d, '[data-a=start]').click();
  bench(d).querySelector('.wchip[data-v="135"]').click();
  assert.deepStrictEqual(weights(bench(d)), ['135', '135', '135']);
  assert.match(bench(d).querySelector('.plate').textContent, /45 bar \+ 45 \/ side/);
  bench(d).querySelector('[data-a=done]').click();
  bench(d).querySelector('.wchip[data-v="155"]').click();
  assert.deepStrictEqual(weights(bench(d)), ['135', '155', '155'], 'done set is kept');
  assert.match(bench(d).querySelector('.plate').textContent, /45 bar \+ 45 \+ 10 \/ side/);
});

test('a hand-typed later set stops following', () => {
  const { d, w } = open();
  q(d, '[data-a=start]').click();
  bench(d).querySelector('.wchip[data-v="135"]').click();
  const third = bench(d).querySelectorAll('input[data-f=w]')[2];
  third.value = '125'; third.dispatchEvent(new w.Event('input', { bubbles: true }));
  bench(d).querySelector('.wchip[data-v="115"]').click();
  assert.deepStrictEqual(weights(bench(d)), ['115', '115', '125']);
});

test('switching bench to dumbbell floor press converts to per-dumbbell weight', () => {
  const { d } = open();
  q(d, '[data-a=start]').click();
  bench(d).querySelector('.wchip[data-v="135"]').click();
  bench(d).querySelectorAll('[data-a=done]').forEach(b => b.click());
  [...d.querySelectorAll('.ex')].slice(1).forEach(ex => { const c = ex.querySelector('.wchip'); if (c) c.click(); });
  q(d, '[data-a=finish]').click(); q(d, '[data-a=home]').click();
  q(d, '[data-a=swapday]').click();
  q(d, '[data-a=feel][data-v=recover]').click();
  q(d, '[data-a=start]').click();
  assert.strictEqual(bench(d).querySelector('h2').textContent, 'Dumbbell floor press');
  assert.strictEqual(bench(d).querySelector('input[data-f=w]').value, '45');
  assert.match(bench(d).querySelector('.lbl').textContent, /lb each/);
});

test('typing into the active set fills later sets and keeps the input element', () => {
  const { d, w } = open();
  q(d, '[data-a=start]').click();
  const first = bench(d).querySelector('input[data-f=w]');
  first.value = '140'; first.dispatchEvent(new w.Event('input', { bubbles: true }));
  first.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.strictEqual(bench(d).querySelector('input[data-f=w]'), first, 'no re-render on change');
  assert.deepStrictEqual(weights(bench(d)), ['140', '140', '140']);
  assert.ok(bench(d).querySelector('.wchip.on[data-v="140"]'));
  assert.match(bench(d).querySelector('.plate').textContent, /45 \+ 2\.5 \/ side/);
});
