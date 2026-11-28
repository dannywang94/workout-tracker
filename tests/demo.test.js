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

test('every exercise version has both demo photos on disk', () => {
  const ids = [...HTML.matchAll(/\['[^']*','[^']*','(?:bb|db1|db2|bw)','([^']+)'\]/g)].map(m => m[1]);
  assert.strictEqual(ids.length, 24);
  for (const id of new Set(ids)) for (const f of ['0.jpg', 'demo.gif'])
    assert.ok(fs.existsSync(path.join(ROOT, 'demos', id, f)), `missing demos/${id}/${f}`);
});

test('Show how toggles the demo for one exercise', () => {
  const dom = new JD(HTML, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/' });
  const d = dom.window.document;
  d.querySelector('[data-a=start]').click();
  assert.strictEqual(d.querySelectorAll('.demo').length, 0, 'hidden by default');
  d.querySelector('[data-a=guide][data-i="0"]').click();
  const demo = d.querySelector('.ex .demo');
  assert.ok(demo);
  assert.match(demo.querySelector('img').getAttribute('src'), /^demos\/Barbell_Bench_Press_-_Medium_Grip\/demo\.gif$/);
  d.querySelector('[data-a=guide][data-i="0"]').click();
  assert.strictEqual(d.querySelectorAll('.demo').length, 0);
});

test('hidden overlays really hide (rest bar)', () => {
  const html = HTML;
  assert.match(html, /\.rest\[hidden\]\{display:none\}/);
});

test('deploy publishes the demos folder', () => {
  const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'deploy.yml'), 'utf8');
  assert.match(wf, /cp -r[^\n]*\bdemos\b/);
});
