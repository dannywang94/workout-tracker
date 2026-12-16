#!/usr/bin/env node
// QA checks for the workout tracker. `npm run qa`. Exit 1 on any FAIL; WARN does not fail.
// Static checks (assets, audio, design rules, versions), then a seeded random-click run in jsdom.
const fs = require('fs'), path = require('path'), cp = require('child_process');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = read('index.html');
const res = [];
const rec = (lvl, name, msg) => res.push({ lvl, name, msg });
const ok = (name, cond, msg) => rec(cond ? 'PASS' : 'FAIL', name, cond ? '' : msg);
const warn = (name, cond, msg) => rec(cond ? 'PASS' : 'WARN', name, cond ? '' : msg);

// 1. Versions
const ver = (html.match(/const VERSION='([^']+)'/) || [])[1];
const notes = read('NOTES.md');
const noteVer = (notes.match(/^## v(\d+\.\d+\.\d+)/gm) || []).pop();
ok('version in NOTES', !!ver && noteVer === '## v' + ver, `VERSION ${ver} but the newest NOTES.md heading is ${noteVer}`);

// 2. Assets referenced exist
const manifest = JSON.parse(read('manifest.webmanifest'));
for (const i of manifest.icons || []) ok('icon ' + i.src, fs.existsSync(path.join(ROOT, i.src)), 'missing ' + i.src);
const swCache = (read('sw.js').match(/workout-tracker-v\d+/) || [])[0];
ok('service worker cache name', !!swCache, 'no cache name in sw.js');
const audioFiles = [...new Set(html.match(/hoops-[a-z0-9-]+\.mp3/g) || [])];
for (let i = 1; i <= 5; i++) audioFiles.push(`hoops-recap-${i}.mp3`);
for (const f of new Set(audioFiles)) ok('audio file ' + f, fs.existsSync(path.join(ROOT, f)), 'missing ' + f);
const wf = read('.github/workflows/deploy.yml');
ok('deploy copies audio', /hoops-\*\.mp3/.test(wf), 'workflow cp line does not copy hoops-*.mp3');
ok('deploy copies icons and sw', /sw\.js/.test(wf) && /icons/.test(wf), 'workflow cp line misses sw.js or icons');

// 3. Session table: blocks are contiguous and end at the total; audio length matches
let SESS = null;
try {
  const m = html.match(/const SESS=(\{[\s\S]*?\});\nconst SESSBYID/);
  SESS = new Function('return ' + m[1])();
} catch (e) { rec('FAIL', 'load SESS', String(e)) }
const hasFfprobe = (() => { try { cp.execSync('ffprobe -version', { stdio: 'ignore' }); return true } catch (e) { return false } })();
warn('ffprobe available (audio length checks)', hasFfprobe, 'ffprobe not installed; audio length checks skipped');
if (SESS) for (const [k, s] of Object.entries(SESS)) {
  if (s.blocks) {
    let t = 0, good = true;
    for (const [, st, len] of s.blocks) { if (Math.abs(st - t) > 0.01) good = false; t = st + len }
    ok(`blocks contiguous: ${k}`, good && t === s.total, `blocks of ${k} are not contiguous or do not end at ${s.total} (end ${t})`);
  }
  for (const [m, f] of Object.entries(s.files)) {
    if (!hasFfprobe || !fs.existsSync(path.join(ROOT, f))) continue;
    const d = parseFloat(cp.execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 ${path.join(ROOT, f)}`).toString());
    ok(`audio length ${f}`, Math.abs(d - s.total) < 3, `${f} is ${d.toFixed(1)}s, ${k} expects ${s.total}s`);
    ok(`audio is mono ${f}`, parseInt(cp.execSync(`ffprobe -v error -show_entries stream=channels -of csv=p=0 ${path.join(ROOT, f)}`).toString(), 10) === 1, 'not mono');
  }
  ok(`modes have files: ${k}`, s.modes.every(m => s.files[m]), `${k} lists a mode without a file`);
}
const totalMB = fs.readdirSync(ROOT).filter(f => f.endsWith('.mp3')).reduce((a, f) => a + fs.statSync(path.join(ROOT, f)).size, 0) / 1048576;
warn('audio size', totalMB < 150, `audio is ${totalMB.toFixed(0)} MB; GitHub Pages sites should stay under 1 GB and repos under about 1 GB`);

// 4. Design and safety rules from CLAUDE.md
ok('[hidden] rule', /\[hidden\]\s*\{\s*display:\s*none/.test(html), 'missing [hidden]{display:none}');
const hexes = [...html.matchAll(/#([0-9a-f]{6})\b/gi)].map(m => m[1]);
const hue = h => { const [r, g, b] = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return -1; let x = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; x *= 60; return x < 0 ? x + 360 : x };
const sat = h => { const [r, g, b] = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(mx + mn - 1)) };
const violet = [...new Set(hexes)].filter(h => { const x = hue(h); return x >= 255 && x <= 300 && sat(h) > 0.2 });
ok('no violet or lavender', violet.length === 0, 'violet-ish colors: ' + violet.join(', '));
ok('no external requests in code', !/https?:\/\/(?!www\.w3\.org|github\.com|example)/.test(html.replace(/<meta[^>]*>/g, '')), 'http(s) URL found in index.html');
ok('CSP meta present', /http-equiv="Content-Security-Policy"/.test(html), 'no CSP meta');
ok('no eval or document.write', !/\beval\s*\(|new Function\(|document\.write\(/.test(html), 'eval/Function/document.write in app code');
ok('no inline event handlers', !/\son(click|load|error|input|change)=/i.test(html), 'inline on* handler found');
ok('localStorage key kept', html.includes("'workout-tracker'"), 'storage key workout-tracker not found');
const small = [...html.matchAll(/min-height:\s*(\d+)px/g)].map(m => +m[1]).filter(n => n < 44 && n > 0);
warn('tap targets', small.length === 0, `min-height under 44px used ${small.length}x (${small.join(', ')}); check they are not tap targets`);
ok('viewport meta', /name="viewport"/.test(html), 'no viewport meta');

// 5. Random-click run
function fuzz(seed, steps) {
  let s = seed; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const errors = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://qa.test/', beforeParse(w) {
    w.addEventListener('error', e => errors.push(e.message));
    w.fetch = () => Promise.resolve({ ok: true });
    w.confirm = () => rnd() < 0.2; w.alert = () => {}; w.prompt = () => null;
    w.Audio = function () { this.play = () => Promise.resolve(); this.pause = () => {}; this.addEventListener = () => {}; this.currentTime = 0 };
    w.speechSynthesis = { speak() {}, cancel() {}, getVoices: () => [] }; w.SpeechSynthesisUtterance = function (t) { this.text = t };
    w.SpeechRecognition = function () { this.start = () => {}; this.stop = () => {}; this.abort = () => {} };
    w.HTMLElement.prototype.scrollIntoView = () => {};
  } });
  const w = dom.window, d = w.document;
  for (let i = 0; i < steps; i++) {
    const els = [...d.querySelectorAll('[data-a]')].filter(e => !e.disabled && !e.hidden && !/delete|reset|clear|wipe|import/i.test(e.dataset.a));
    if (!els.length) break;
    if (rnd() < 0.15 && typeof w.hoopsTick === 'function') { try { w.hoopsTick() } catch (e) { errors.push('tick: ' + e.message) } }
    const el = els[Math.floor(rnd() * els.length)];
    const inputs = [...d.querySelectorAll('input')];
    if (inputs.length && rnd() < 0.25) { const inp = inputs[Math.floor(rnd() * inputs.length)]; inp.value = ['', '0', '-5', '1e9', 'abc', '135', '99999999999', '<b>x</b>', '1.2.3', '..', '0000000', '.5', '12.'][Math.floor(rnd() * 12)]; inp.dispatchEvent(new w.Event('input', { bubbles: true })); inp.dispatchEvent(new w.Event('change', { bubbles: true })) }
    try { el.click() } catch (e) { errors.push(`click ${el.dataset.a}: ${e.message}`) }
  }
  const raw = w.localStorage.getItem('workout-tracker');
  let parsed = null; try { parsed = JSON.parse(raw) } catch (e) { errors.push('saved data is not valid JSON') }
  const banner = !!d.getElementById('oops') && !d.getElementById('oops').hidden && d.getElementById('oops').textContent.trim().length > 0;
  w.close();
  // reload the saved data and make sure nothing is flagged as unreadable
  const dom2 = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://qa.test/', beforeParse(x) { if (raw) x.localStorage.setItem('workout-tracker', raw); x.fetch = () => Promise.resolve({ ok: true }); x.addEventListener('error', e => errors.push('reload: ' + e.message)) } });
  const unreadable = /could not be read|couldn.t be read/i.test(dom2.window.document.getElementById('main').textContent);
  dom2.window.close();
  return { errors, parsed: !!parsed, banner, unreadable };
}
const SEEDS = [1, 7, 42, 1234, 99999];
for (const sd of SEEDS) {
  const r = fuzz(sd, 400);
  ok(`random clicks seed ${sd}: no JS errors`, r.errors.length === 0, r.errors.slice(0, 3).join(' | '));
  ok(`random clicks seed ${sd}: saved data valid and reloads cleanly`, r.parsed && !r.unreadable && !r.banner, `parsed=${r.parsed} unreadable=${r.unreadable} errorBanner=${r.banner}`);
}

// Report
const fails = res.filter(r => r.lvl === 'FAIL'), warns = res.filter(r => r.lvl === 'WARN');
for (const r of res.filter(x => x.lvl !== 'PASS')) console.log(`${r.lvl}  ${r.name}: ${r.msg}`);
console.log(`\nQA: ${res.length - fails.length - warns.length} passed, ${warns.length} warnings, ${fails.length} failed`);
process.exit(fails.length ? 1 : 0);
