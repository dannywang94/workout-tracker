// Locks the Content-Security-Policy to the exact inline script in a built index.html:
// replaces 'unsafe-inline' for scripts with the script's SHA-256, so injected script can't run.
// Usage: node tools/csp-hash.js _site/index.html
const fs = require('fs');
const crypto = require('crypto');
const file = process.argv[2];
if (!file) { console.error('usage: node tools/csp-hash.js <index.html>'); process.exit(2); }
const html = fs.readFileSync(file, 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (scripts.length !== 1 || /<script\s+[^>]*src=/i.test(html)) { console.error('expected exactly one inline script and no external scripts'); process.exit(1); }
const hash = crypto.createHash('sha256').update(scripts[0][1], 'utf8').digest('base64');
const from = "script-src 'self' 'unsafe-inline'";
if (html.split(from).length !== 2) { console.error('script-src directive not found exactly once'); process.exit(1); }
fs.writeFileSync(file, html.replace(from, `script-src 'self' 'sha256-${hash}'`));
console.log('CSP script hash set:', hash);
