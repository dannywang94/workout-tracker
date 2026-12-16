const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const { JSDOM } = require('jsdom');
const WINS = [];
test.after(() => WINS.forEach(w => w.close()));
class JD extends JSDOM { constructor(...a) { super(...a); WINS.push(this.window); } }
const ROOT = path.join(__dirname, '..');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const SW = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const KEY = 'workout-tracker';

function open(storage) {
  const errors = [];
  const dom = new JD(HTML, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/',
    beforeParse(win) { win.addEventListener('error', e => errors.push(e.message)); if (storage != null) win.localStorage.setItem(KEY, storage); } });
  return { w: dom.window, d: dom.window.document, errors };
}
const click = (d, sel) => { const el = d.querySelector(sel); assert.ok(el, 'missing ' + sel); el.click(); };
const tab = (env, t) => click(env.d, `[data-a=tab][data-v=${t}]`);
const store = env => JSON.parse(env.w.localStorage.getItem(KEY));
const injected = env => env.d.querySelectorAll('img[src=x], script:not(:first-of-type), [onerror], [onclick], [onload]').length;
const PAYLOAD = '"><img src=x onerror="window.__pwn=1"><script>window.__pwn=1</script>';

test('policy: no outside hosts, no web fonts, strict CSP', () => {
  const all = HTML + SW + fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8');
  const hosts = [...all.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map(m => m[1]);
  assert.deepStrictEqual([...new Set(hosts)], ['github.com'], 'only the feedback link may leave the app');
  assert.ok(!/fonts\.(googleapis|gstatic)/.test(all));
  const csp = HTML.match(/Content-Security-Policy" content="([^"]+)"/);
  assert.ok(csp, 'CSP meta present');
  const c = csp[1];
  assert.match(c, /default-src 'none'/);
  assert.match(c, /connect-src 'self'/);
  assert.match(c, /base-uri 'none'/);
  assert.match(c, /form-action 'none'/);
  assert.ok(!/unsafe-eval/.test(c) && !/script-src[^;]*(https?:|\*)/.test(c) && !/img-src[^;]*https?:/.test(c));
  assert.match(HTML, /name="referrer" content="no-referrer"/);
});

test('code: no eval, Function(), document.write or inline event attributes', () => {
  const code = HTML.match(/<script>([\s\S]*)<\/script>/)[1];
  assert.ok(!/\beval\s*\(|new Function|document\.write|\.outerHTML\s*=|insertAdjacentHTML/.test(code));
  assert.ok(!/\son(click|error|load|input|change)\s*=/i.test(HTML.replace(/<script>[\s\S]*<\/script>/, '')));
  assert.strictEqual((HTML.match(/<script/g) || []).length, 1, 'one inline script so one CSP hash covers it');
});

test('deploy: CSP hash tool locks scripts to the exact inline script', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'csp-'));
  const f = path.join(dir, 'index.html');
  fs.writeFileSync(f, HTML);
  execFileSync('node', [path.join(ROOT, 'tools', 'csp-hash.js'), f]);
  const out = fs.readFileSync(f, 'utf8');
  assert.match(out, /script-src 'self' 'sha256-[A-Za-z0-9+/]+=*'/);
  assert.ok(!/script-src[^;]*unsafe-inline/.test(out));
  const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'deploy.yml'), 'utf8');
  assert.match(wf, /csp-hash\.js _site\/index\.html/);
  assert.match(wf, /hoops-opening-night\.mp3/);
  // a changed script gets a different hash
  const f2 = path.join(dir, 'b.html'); fs.writeFileSync(f2, HTML.replace('const VERSION=', 'const VERSIONX=1;const VERSION='));
  execFileSync('node', [path.join(ROOT, 'tools', 'csp-hash.js'), f2]);
  assert.notStrictEqual(out.match(/sha256-[^']+/)[0], fs.readFileSync(f2, 'utf8').match(/sha256-[^']+/)[0]);
});

test('service worker: caches only good same-origin responses and leaves media range requests alone', () => {
  assert.match(SW, /r\.ok && r\.status === 200/);
  assert.match(SW, /headers\.has\('range'\)/);
  assert.match(SW, /origin !== location\.origin/);
  assert.match(SW, /method !== 'GET'/);
});

test('hostile saved data cannot inject markup or crash the app, and the original is kept', () => {
  const evil = JSON.stringify({ v: 1, bw: PAYLOAD, next: PAYLOAD, feel: PAYLOAD, tab: 'history',
    log: [{ day: 0, feel: 'normal', end: 1, min: PAYLOAD, kcal: 5, ex: [{ id: PAYLOAD, feel: 'normal', vi: 0, sets: [] }] }, 'junk', null, 7],
    notes: [{ t: PAYLOAD, at: 'now' }, { t: 'fine note', at: 5 }], cal: [{ est: 0, watch: 'x', min: 1 }], hoops: [{ at: 1, min: 25, kcal: 100, full: true, ladder: 99 }, { at: 2, min: 25, kcal: 100, full: true, ladder: 3, pressure: 2, winners: 4, effort: 'easy' }],
    cur: { day: PAYLOAD, ex: 'no' }, hoopsVoice: { a: 1 } });
  const env = open(evil);
  for (const t of ['today', 'hoops', 'history', 'settings']) tab(env, t);
  assert.deepStrictEqual(env.errors, []);
  assert.strictEqual(env.w.__pwn, undefined);
  assert.strictEqual(injected(env), 0);
  const S = store(env);
  assert.strictEqual(S.bw, 170); assert.strictEqual(S.next, 0); assert.strictEqual(S.feel, 'normal'); assert.strictEqual(S.cur, null);
  assert.deepStrictEqual(S.log, []);
  assert.deepStrictEqual(S.notes.map(n => n.t), ['fine note']);
  assert.deepStrictEqual(S.cal, []);
  assert.strictEqual(S.hoops.length, 1); assert.strictEqual(S.hoops[0].ladder, 3);
  assert.strictEqual(S.hoopsVoice, undefined);
  assert.strictEqual(env.w.localStorage.getItem('workout-tracker-unreadable'), evil, 'untouched original kept aside');
  tab(env, 'today');
  assert.match(env.d.getElementById('main').textContent, /could not be read and were skipped/);
});

test('valid data passes through untouched and nothing is backed up', () => {
  const env = open();
  click(env.d, '[data-a=start]');
  env.d.querySelectorAll('input[data-f=w]').forEach(i => { i.value = '135'; i.dispatchEvent(new env.w.Event('input', { bubbles: true })); });
  [...env.d.querySelectorAll('[data-a=done]')].forEach(b => b.click());
  click(env.d, '[data-a=finish]'); click(env.d, '[data-a=home]');
  tab(env, 'settings');
  env.d.getElementById('note').value = 'Felt great <b>today</b> & "ok"'; click(env.d, '[data-a=note]');
  const before = env.w.localStorage.getItem(KEY);
  const env2 = open(before);
  assert.deepStrictEqual(store(env2).log, JSON.parse(before).log);
  assert.deepStrictEqual(store(env2).notes, JSON.parse(before).notes);
  assert.strictEqual(env2.w.localStorage.getItem('workout-tracker-unreadable'), null);
  tab(env2, 'today');
  assert.ok(!/could not be read/.test(env2.d.getElementById('main').textContent));
  assert.deepStrictEqual(env2.errors, []);
});

test('prototype keys in saved data do not touch the app object', () => {
  const env = open('{"v":1,"__proto__":{"polluted":1},"constructor":{"x":1},"bw":180}');
  tab(env, 'settings');
  assert.strictEqual(({}).polluted, undefined);
  assert.strictEqual(env.w.eval('({}).polluted'), undefined);
  assert.strictEqual(store(env).bw, 180);
  assert.strictEqual(env.w.localStorage.getItem('workout-tracker-unreadable') !== null, true);
});

test('importing a hostile backup is cleaned, bounded and keeps the previous data aside', () => {
  const env = open();
  tab(env, 'settings');
  const imp = txt => { env.d.getElementById('imp').value = txt; click(env.d, '[data-a=import]'); };
  imp('{"data":{"log":"nope"}}');
  assert.match(env.d.getElementById('main').textContent, /doesn.t look like a backup/);
  imp('x'.repeat(3.1e6));
  assert.match(env.d.getElementById('main').textContent, /doesn.t look like a backup/);
  imp('[1,2,3]'); assert.match(env.d.getElementById('main').textContent, /doesn.t look like a backup/);
  const evil = { app: 'workout-tracker', data: JSON.parse('{"v":1,"log":[{"day":9}],"bw":"<img src=x onerror=window.__pwn=1>","hoops":[],"__proto__":{"polluted":1}}') };
  imp(JSON.stringify(evil));
  const t = env.d.getElementById('main').textContent;
  assert.match(t, /Restored 0 workouts/); assert.match(t, /skipped/); assert.match(t, /kept aside/);
  assert.strictEqual(env.w.__pwn, undefined); assert.strictEqual(injected(env), 0);
  assert.strictEqual(env.d.getElementById('bw').value, '170');
  assert.strictEqual(({}).polluted, undefined);
  assert.ok(env.w.localStorage.getItem('workout-tracker-before-import'));
});

test('a good backup round-trips through export and import', () => {
  const env = open();
  click(env.d, '[data-a=start]');
  env.d.querySelectorAll('input[data-f=w]').forEach(i => { i.value = '135'; i.dispatchEvent(new env.w.Event('input', { bubbles: true })); });
  [...env.d.querySelectorAll('[data-a=done]')].forEach(b => b.click());
  click(env.d, '[data-a=finish]'); click(env.d, '[data-a=home]');
  const log = store(env).log;
  const backup = JSON.stringify({ app: 'workout-tracker', version: '0', data: store(env) });
  const env2 = open(); tab(env2, 'settings');
  env2.d.getElementById('imp').value = backup; click(env2.d, '[data-a=import]');
  assert.match(env2.d.getElementById('main').textContent, /Restored 1 workouts/);
  assert.deepStrictEqual(store(env2).log, log);
});

test('user text is always escaped, including quotes', () => {
  const env = open();
  assert.match(HTML, /const esc=t=>String\(t\)\.replace\(\/\[&<>"'\]\/g/, 'esc covers & < > and both quote types');
  assert.ok(HTML.includes("'\\'':'&#39;'") || HTML.includes("\"'\":'&#39;'"));
  tab(env, 'settings');
  env.d.getElementById('note').value = PAYLOAD; click(env.d, '[data-a=note]');
  assert.strictEqual(injected(env), 0); assert.strictEqual(env.w.__pwn, undefined);
  assert.ok(env.d.querySelector('a[data-a=send]').getAttribute('href').startsWith('https://github.com/dannywang94/workout-tracker/issues/new'));
  assert.strictEqual(env.d.querySelector('a[data-a=send]').getAttribute('rel'), 'noopener');
});

test('a crash shows a calm message, not a blank screen, and does not touch saved data', () => {
  const env = open();
  tab(env, 'history');
  const before = env.w.localStorage.getItem(KEY);
  env.w.dispatchEvent(new env.w.ErrorEvent('error', { message: 'boom' }));
  const msg = env.d.getElementById('oops');
  assert.ok(msg); assert.match(msg.textContent, /Your saved data is safe/);
  env.w.dispatchEvent(new env.w.ErrorEvent('error', { message: 'again' }));
  assert.strictEqual(env.d.querySelectorAll('#oops').length, 1);
  assert.strictEqual(env.w.localStorage.getItem(KEY), before);
});

test('storage failures never throw: blocked or full storage still opens the app', () => {
  const errors = [];
  const dom = new JD(HTML, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/',
    beforeParse(win) {
      win.addEventListener('error', e => errors.push(e.message));
      Object.defineProperty(win, 'localStorage', { get() { throw new Error('denied'); } });
    } });
  const d = dom.window.document;
  d.querySelector('[data-a=tab][data-v=settings]').click();
  assert.deepStrictEqual(errors, []);
  assert.ok(d.getElementById('main').textContent.length > 50);
});

test('privacy and safety wording ships in Settings and Hoops', () => {
  const env = open();
  tab(env, 'settings');
  assert.match(env.d.getElementById('main').textContent, /Everything stays on this phone/);
  assert.match(env.d.getElementById('main').textContent, /not medical advice/i);
  tab(env, 'hoops');
  assert.match(env.d.getElementById('main').textContent, /Not medical advice/);
});
