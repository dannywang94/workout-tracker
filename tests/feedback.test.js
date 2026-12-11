const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const WINS = [];
test.after(() => WINS.forEach(w => w.close()));
const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function open(data) {
  const dom = new JSDOM(HTML, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/',
    beforeParse(win) { if (data) win.localStorage.setItem('workout-tracker', JSON.stringify(data)); } });
  WINS.push(dom.window);
  const w = dom.window, d = w.document;
  // jsdom cannot navigate; keep the click but drop the page load
  d.addEventListener('click', e => { if (e.target.closest('a')) e.preventDefault(); });
  d.querySelector('[data-a=tab][data-v=settings]').click();
  return { w, d };
}
const link = d => d.querySelector('a[data-a=send]');
const params = d => new URL(link(d).href).searchParams;
const saved = w => JSON.parse(w.localStorage.getItem('workout-tracker'));
const tick = () => new Promise(r => setTimeout(r, 10));

test('a saved note becomes a pre-filled feedback issue', async () => {
  const { w, d } = open();
  assert.strictEqual(link(d), null);
  d.getElementById('note').value = 'Rest timer & chips <too small>';
  d.querySelector('[data-a=note]').click();
  assert.match(link(d).href, /^https:\/\/github\.com\/dannywang94\/workout-tracker\/issues\/new\?/);
  assert.strictEqual(params(d).get('labels'), 'feedback');
  assert.match(params(d).get('body'), /Rest timer & chips <too small>/);
  link(d).click();
  await tick();
  assert.ok(saved(w).notes[0].sent);
  assert.strictEqual(link(d).textContent, 'Send again');
});

test('only unsent notes are sent, and old data is kept', () => {
  const { w, d } = open({ v: 1, log: [], notes: [{ t: 'old one', at: 1, sent: 2 }, { t: 'new one', at: 3 }] });
  assert.match(params(d).get('body'), /new one/);
  assert.doesNotMatch(params(d).get('body'), /old one/);
  assert.strictEqual(saved(w).notes.length, 2);
});

test('a long list stays within link limits and the rest wait', async () => {
  const notes = Array.from({ length: 40 }, (_, i) => ({ t: `note ${i} ` + 'é💪'.repeat(200), at: i + 1 }));
  const { w, d } = open({ v: 1, log: [], notes });
  assert.ok(link(d).href.length <= 7000);
  link(d).click();
  await tick();
  const sent = saved(w).notes.filter(n => n.sent).length;
  assert.ok(sent >= 1 && sent < 40);
  assert.strictEqual(link(d).textContent, 'Send to GitHub');
});
