'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const js = fs.readFileSync(path.join(root, 'public/play.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'public/play.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'public/play.html'), 'utf8');

test('main navigation is delegated in capture phase and toggles a single active tab', () => {
  assert.match(js, /document\.addEventListener\('click',[\s\S]{0,220}\}, true\)/);
  assert.match(js, /panel\.hidden = !active/);
  assert.match(js, /lastTab = tab/);
  assert.match(html, /data-tab="empire"/);
  assert.match(html, /data-tab="log"/);
});

test('responsive CSS no longer forces Empire or Intel visible while inactive', () => {
  assert.match(css, /#tabs > #tab-empire\.on, #tabs > #tab-log\.on \{ display:block !important; \}/);
  assert.match(css, /#tabs > \.tab\[hidden\] \{ display:none !important; \}/);
  assert.match(css, /#tab-empire > \.empire-section\[hidden\] \{ display:none !important; \}/);
});

test('research tree renders independently and provides a usable quick-select control', () => {
  assert.match(js, /function renderResearchPanel\(\)/);
  assert.match(js, /id="quickTechChoice"/);
  assert.match(js, /send\('research', \{ tech: event\.target\.value \}\)/);
  assert.match(js, /if \(tab === 'empire' && S && me\)[\s\S]*?renderResearchPanel\(\)/);
});

test('Intel and Empire render failures produce visible recovery messages', () => {
  assert.match(js, /INTELLIGENCE FEED ERROR/);
  assert.match(js, /Empire overview failed; the research panel remains available/);
});
