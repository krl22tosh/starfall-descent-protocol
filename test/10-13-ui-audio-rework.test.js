'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('10.14 release retains the 10.13 browser and audio reliability fixes', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.version, require('../package.json').version);
  assert.match(read('server.js'), /version: RELEASE_VERSION/);
  assert.match(read('android/app/build.gradle'), /versionName '12\.28\.1'/);
  assert.match(read('androidtv/app/build.gradle'), /versionName '12\.28\.1'/);
});

test('10.14 Android app retains direct player launch without nested iframes', () => {
  const app = read('public/app.html');
  assert.match(app, /location\.replace\('\/play\?surface=app/);
  assert.doesNotMatch(app, /<iframe/i);
  assert.match(read('public/play.html'), /dataset\.surface/);
  assert.match(read('public/play.html'), /play-ui\.css/);
});

test('10.14 player retains mutually exclusive unit dock and location action menu', () => {
  const js = read('public/play.js'), css = read('public/play-ui.css');
  assert.match(js, /has-location-menu/);
  assert.match(css, /\.mapwrap\.has-location-menu #unitCommandDock\{display:none!important\}/);
  assert.match(css, /\.unit-command-dock\{[^}]*max-height:34%/);
});

test('10.14 TV narration retains the queued audio-unlock behavior', () => {
  const tv = read('public/tv.js'), html = read('public/index.html'), server = read('server.js');
  assert.match(tv, /if \(sp\.busy \|\| !unlocked\) return/);
  assert.match(tv, /Math\.max\(0, \(S\.narrSeq \|\| 0\) - 1\)/);
  assert.match(tv, /speechSynthesis\.speak\(u\)/);
  assert.doesNotMatch(tv, /speechSynthesis\.cancel\(\)/);
  // 12.24.1 removed the blocking audio gate on purpose: no enableSound
  // overlay may return, and tv.js must tolerate its absence.
  assert.doesNotMatch(html, /id="enableSound"/);
  assert.match(tv, /\$\('enableSound'\)\?\.addEventListener/);
  assert.match(server, /voice: true/);
  assert.match(server, /aiSettings\.aiNarrator = true/);
});

test('10.14 WebAudio scheduler retains stale-note protection', () => {
  const sfx = read('public/sfx.js');
  assert.match(sfx, /c\.state !== 'running'/);
  assert.match(sfx, /nextT < c\.currentTime - \.75/);
  assert.match(sfx, /chordEnd = 0/);
});
