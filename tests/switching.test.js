const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const WINS = [];
test.after(() => WINS.forEach(w => w.close()));
class JD extends JSDOM { constructor(...a) { super(...a); WINS.push(this.window); } }
const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const KEY = 'workout-tracker', BAD = 'workout-tracker-unreadable';

function open(storage, extra = {}) {
  const errors = [];
  const dom = new JD(HTML, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/',
    beforeParse(win) {
      win.addEventListener('error', e => errors.push(e.message));
      if (storage != null) win.localStorage.setItem(KEY, storage);
      for (const [k, v] of Object.entries(extra)) win.localStorage.setItem(k, v);
    } });
  return { dom, w: dom.window, d: dom.window.document, errors };
}
const click = (d, sel) => { const el = d.querySelector(sel); assert.ok(el, 'missing ' + sel); el.click(); };
const saved = env => JSON.parse(env.w.localStorage.getItem(KEY));
const bench = env => saved(env).cur.ex.filter(e => e.id === 'bench');
const card = env => saved(env).cur.ex.findIndex(e => e.id === 'bench' && !e.part);
const part = (env, vi) => saved(env).cur.ex.findIndex(e => e.id === 'bench' && e.part && e.vi === vi);
const ver = (env, vi) => click(env.d, `[data-a=vi][data-i="${card(env)}"][data-v="${vi}"]`);
const eff = (env, f) => click(env.d, `[data-a=efeel][data-i="${card(env)}"][data-v=${f}]`);
const tick = (env, i, j) => click(env.d, `[data-a=done][data-i="${i}"][data-j="${j}"]`);
const addset = env => click(env.d, `[data-a=addset][data-i="${card(env)}"]`);
const delset = env => click(env.d, `[data-a=delset][data-i="${card(env)}"]`);
function type(env, i, j, v, f = 'w') {
  const el = env.d.getElementById(`${f}-${i}-${j}`);
  el.value = String(v); el.dispatchEvent(new env.w.Event('input', { bubbles: true }));
}
const summary = env => bench(env).map(e => [e.vi, e.sets.filter(s => s.done).length, e.sets.length, !!e.part]);
function start(weight = 100) {
  const env = open();
  click(env.d, '[data-a=start]');
  if (weight != null) type(env, 0, 0, weight);
  return env;
}
function finishAll(env, weight) {
  env.d.querySelectorAll('input[data-f=w]').forEach(i => { if (!i.value) { i.value = String(weight); i.dispatchEvent(new env.w.Event('input', { bubbles: true })); } });
  for (let n = 0; n < 60; n++) {
    const b = env.d.querySelector('[data-a=done][aria-pressed=false]');
    if (!b) break; b.click();
  }
  click(env.d, '[data-a=finish]');
}

test('re-tapping the selected version or effort changes nothing', () => {
  const env = start();
  tick(env, 0, 0); addset(env); type(env, 0, 2, 110);
  const before = JSON.stringify(saved(env).cur);
  ver(env, 1); eff(env, 'normal');
  assert.strictEqual(JSON.stringify(saved(env).cur), before);
});

test('2 Done on Standard then Easier splits; switching back merges', () => {
  const env = start();
  tick(env, 0, 0); tick(env, 0, 1);
  ver(env, 0);
  assert.deepStrictEqual(summary(env), [[1, 2, 2, true], [0, 0, 1, false]]);
  ver(env, 1);
  assert.deepStrictEqual(summary(env), [[1, 2, 3, false]]);
  assert.strictEqual(saved(env).cur.ex.length, 4);
  assert.deepStrictEqual(env.errors, []);
});

test('no Done sets: version change keeps one entry', () => {
  const env = start();
  ver(env, 0); ver(env, 2);
  assert.deepStrictEqual(summary(env), [[2, 0, 3, false]]);
});

test('3 Done then Recover keeps all 3', () => {
  const env = start();
  [0, 1, 2].forEach(j => tick(env, 0, j));
  eff(env, 'recover');
  assert.deepStrictEqual(summary(env), [[1, 3, 3, false]]);
});

test('typed weight survives Normal to Push with 4 sets', () => {
  const env = start(115);
  eff(env, 'push');
  assert.deepStrictEqual(bench(env)[0].sets.map(s => +s.w), [115, 115, 115, 115]);
});

test('untouched exercise switched to Recover gets reduced weight', () => {
  const env = start();
  finishAll(env, 100);
  click(env.d, '[data-a=home]');
  click(env.d, '[data-a=swapday]');
  click(env.d, '[data-a=start]');
  assert.strictEqual(+bench(env)[0].sets[0].w, 105);
  eff(env, 'recover');
  assert.deepStrictEqual(bench(env)[0].sets.map(s => +s.w), [80, 80]);
});

test('after a split, "Last ..." is right for each version', () => {
  const env = start();
  tick(env, 0, 0); tick(env, 0, 1);
  ver(env, 0);
  type(env, card(env), 0, 40);
  finishAll(env, 50);
  click(env.d, '[data-a=home]');
  click(env.d, '[data-a=swapday]');
  click(env.d, '[data-a=start]');
  const target = () => env.d.querySelector('.ex .target').textContent;
  assert.match(target(), /Last .*: 100×12, 100×12 lb$/);
  ver(env, 0);
  assert.match(target(), /Last .*: 40×12 lb each$/);
  ver(env, 2);
  assert.match(target(), /First time/);
});

test('saved cur without t/part loads, switches and survives reload', () => {
  const a = start();
  const s = saved(a);
  s.cur.ex.forEach(e => { delete e.t; delete e.part; });
  s.cur.ex[0].sets[0].done = true;
  const env = open(JSON.stringify(s));
  ver(env, 0); eff(env, 'push');
  assert.deepStrictEqual(summary(env), [[1, 1, 1, true], [0, 0, 3, false]]);
  const again = open(env.w.localStorage.getItem(KEY));
  assert.deepStrictEqual(summary(again), summary(env));
  assert.deepStrictEqual([...env.errors, ...again.errors], []);
});

test('Finish with nothing Done leaves log and next day alone', () => {
  const env = start();
  tick(env, 0, 0); tick(env, 0, 0);
  click(env.d, '[data-a=finish]');
  const s = saved(env);
  assert.strictEqual(s.log.length, 0);
  assert.strictEqual(s.next, 0);
  assert.ok(s.cur);
  assert.match(env.d.getElementById('main').textContent, /Nothing marked Done/);
});

test('unreadable storage is preserved byte for byte, also after a second load', () => {
  const junk = '{"v":1,"log":[ é\u{1F4AA}\n\t broken';
  const env = open(junk);
  assert.strictEqual(env.w.localStorage.getItem(BAD), junk);
  const second = open(env.w.localStorage.getItem(KEY), { [BAD]: env.w.localStorage.getItem(BAD) });
  assert.strictEqual(second.w.localStorage.getItem(BAD), junk);
  assert.match(second.d.getElementById('main').textContent, /couldn.t be read/);
  const third = open('other junk', { [BAD]: junk });
  assert.strictEqual(third.w.localStorage.getItem(BAD), junk);
  const extra = Object.keys(third.w.localStorage).filter(k => k.startsWith(BAD + '-'));
  assert.strictEqual(third.w.localStorage.getItem(extra[0]), 'other junk');
});

test('full workout with a split shows in History', () => {
  const env = start();
  tick(env, 0, 0);
  ver(env, 2);
  finishAll(env, 50);
  click(env.d, '[data-a=home]');
  click(env.d, '[data-a=tab][data-v=history]');
  const text = env.d.getElementById('main').textContent;
  assert.match(text, /Bench press100×12/);
  assert.match(text, /Paused bench press/);
  assert.deepStrictEqual(env.errors, []);
});

test('mixed switching never loses Done sets or duplicates a version', () => {
  let seed = 7;
  const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
  const env = start();
  for (let k = 0; k < 400; k++) {
    const before = bench(env).reduce((a, e) => a + e.sets.filter(s => s.done).length, 0);
    const i = card(env), op = rnd(6);
    let delta = 0;
    if (op === 0) ver(env, rnd(3));
    else if (op === 1) eff(env, ['recover', 'normal', 'push'][rnd(3)]);
    else if (op === 2) {
      const all = saved(env).cur.ex;
      const cards = all.map((e, n) => n).filter(n => all[n].id === 'bench');
      const c = cards[rnd(cards.length)], j = rnd(all[c].sets.length);
      const was = all[c].sets[j].done;
      if (!+all[c].sets[j].w) type(env, c, j, 60);
      tick(env, c, j); delta = was ? -1 : 1;
    } else if (op === 3) addset(env);
    else if (op === 4 && bench(env).find(e => !e.part).sets.length > 1) {
      const s = bench(env).find(e => !e.part).sets;
      delta = s[s.length - 1].done ? -1 : 0; delset(env);
    } else if (op === 5) type(env, i, 0, 5 * (rnd(30) + 1));
    const list = bench(env);
    assert.strictEqual(list.reduce((a, e) => a + e.sets.filter(s => s.done).length, 0), before + delta, 'step ' + k);
    assert.strictEqual(new Set(list.map(e => e.vi)).size, list.length, 'step ' + k);
    assert.strictEqual(list.filter(e => !e.part).length, 1);
    assert.ok(list.every(e => e.sets.length > 0));
  }
  assert.deepStrictEqual(env.errors, []);
});

// Known bugs, marked todo so they are reported without failing the run.
test('unticking on a part card then switching back does not add extra sets', () => {
  const env = start();
  tick(env, 0, 0); tick(env, 0, 1);
  ver(env, 0);
  tick(env, part(env, 1), 1);
  ver(env, 1);
  assert.strictEqual(bench(env)[0].sets.length, 3);
});

test('switching back after Done sets keeps weight and reps on the open set', () => {
  const env = start();
  tick(env, 0, 0); tick(env, 0, 1);
  ver(env, 0); ver(env, 1);
  assert.strictEqual(+bench(env)[0].sets[2].w, 100);
  assert.strictEqual(+bench(env)[0].sets[2].r, 12);
});

test('on an untouched exercise the effort sets the set count', () => {
  const env = open();
  click(env.d, '[data-a=start]');
  addset(env); eff(env, 'push'); eff(env, 'normal'); addset(env); eff(env, 'recover'); eff(env, 'normal');
  assert.strictEqual(bench(env)[0].sets.length, 3);
});

test('after only Done taps, Recover lowers the remaining set and leaves the done one', () => {
  const sets = [0, 1, 2].map(() => ({ w: 135, r: 10, done: true }));
  const env = open(JSON.stringify({ v: 1, next: 0, feel: 'normal', log: [{ day: 0, feel: 'normal', end: Date.now() - 864e5,
    min: 30, kcal: 200, ex: [{ id: 'bench', feel: 'normal', vi: 1, sets }] }] }));
  click(env.d, '[data-a=start]');
  tick(env, 0, 0);
  eff(env, 'recover');
  assert.deepStrictEqual(bench(env)[0].sets.map(s => [+s.w, s.done]), [[135, true], [110, false]]);
  assert.deepStrictEqual(env.errors, []);
});

test('heavy Done sets are not relabelled Recover by a later effort change',
  { todo: 'BUG: next Recover suggests the full weight' }, () => {
  const env = start();
  tick(env, 0, 0);
  eff(env, 'recover');
  click(env.d, '[data-a=finish]');
  click(env.d, '[data-a=home]');
  click(env.d, '[data-a=swapday]');
  click(env.d, '[data-a=feel][data-v=recover]');
  click(env.d, '[data-a=start]');
  ver(env, 1);
  assert.strictEqual(+bench(env)[0].sets[0].w, 80);
});
