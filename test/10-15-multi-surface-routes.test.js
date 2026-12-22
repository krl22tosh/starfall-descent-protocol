const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('10.15 exposes dedicated mobile browser and browser-TV routes', () => {
  const server = read('server.js');
  assert.match(server, /app\.get\('\/mobile'.*public', 'play\.html'/);
  assert.match(server, /app\.get\('\/browsertv'.*public', 'browsertv\.html'/);
  assert.match(server, /origin \+ '\/mobile'/);
  assert.match(server, /\+ '\/mobile' \}\)\);/);
});

test('mobile browser is a direct controller page with its own surface stylesheet', () => {
  const html = read('public/play.html');
  const css = read('public/mobile.css');
  assert.match(html, /location\.pathname===\"\/mobile\"\?\"mobile\"/);
  assert.match(html, /href=\"\/mobile\.css\"/);
  assert.match(css, /data-surface=\"mobile\"/);
  assert.match(html, /src=\"\/play\.js\"/);
  assert.doesNotMatch(html, /iframe/i);
});

test('browser TV has its own shell and styling while retaining the live TV renderer', () => {
  const html = read('public/browsertv.html');
  const css = read('public/browser-tv.css');
  assert.match(html, /class=\"browser-tv\"/);
  assert.match(html, /href=\"\/browser-tv\.css\"/);
  assert.match(html, /src=\"\/tv\.js\"/);
  assert.match(css, /body\.browser-tv/);
  assert.doesNotMatch(html, /iframe/i);
});
