const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const panelPath = path.join(__dirname, '..', 'custom_components', 'starfall', 'www', 'starfall-player-panel.js');
const panel = fs.readFileSync(panelPath, 'utf8');

test('Home Assistant player panel does not embed the game in an iframe', () => {
  assert.doesNotMatch(panel, /<iframe|createElement\(['"]iframe['"]\)/i);
  assert.match(panel, /OPEN CAPTAIN CONSOLE/);
  assert.match(panel, /target="_blank"/);
});

test('Home Assistant player panel is width constrained and responsive', () => {
  assert.match(panel, /:host\{[^}]*width:100%[^}]*min-width:0[^}]*max-width:100%/);
  assert.match(panel, /width:100%;min-width:0;max-width:1120px/);
  assert.match(panel, /@media\(max-width:520px\)/);
});

test('player URL validation permits only HTTP and HTTPS', () => {
  assert.match(panel, /\['http:','https:'\]\.includes\(u\.protocol\)/);
});
