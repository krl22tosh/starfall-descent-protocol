'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const js = fs.readFileSync(path.join(root, 'public/play.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'public/play.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'public/play.css'), 'utf8');
test('10.6.2 map supports distant destination selection and a multi-leg course planner', () => {
  assert.match(js, /function plotLongCourse\(goal\)/);
  assert.match(js, /SFx\.dijkstra\(fleet,costFn,9999\)/);
  assert.match(js, /PLOT LONG COURSE/);
  assert.match(js, /MOVE FIRST LEG/);
});
test('10.6.2 map has a detailed hex and icon guide', () => {
  assert.match(html, /id="tileGuide"/);
  for (const term of ['SPACE & TERRAIN','MAP OVERLAYS & MARKERS','UNIT & COMMAND ICONS','Special tile']) assert.ok(js.includes(term), `missing guide topic: ${term}`);
});
test('10.6.2 map defaults to larger hexes and supports a larger zoom range', () => {
  assert.match(js, /const view = \{ size: 40/);
  assert.match(js, /ART\.phoneDefaultHexSize\(CW, CH\)/); /* 12.36.1 bigger phone hex */
  assert.match(js, /Math\.min\(ART\.PHONE_MAX_HEX/);
  assert.match(css, /tile-guide/);
});
