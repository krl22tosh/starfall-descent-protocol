/* 12.37.1 — Android TV build fix.
   MainActivity.java:331 had a `//` comment swallowing the rest of the
   line: the MENU/SETTINGS/GUIDE/INFO branch body and its closing brace
   were commented out, so dispatchKeyEvent never closed and the compiler
   reported "illegal start of expression" at toggleRadio (line 338).
   Those keys must reveal/hide the radio / server bar (Shield remotes
   have no MENU key on some models). A sibling swallow on the WebSettings
   line left setOffscreenPreRaster/setAllowFileAccess/... as dead code. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const TV_JAVA = 'androidtv/app/src/main/java/com/starfalldescent/tv/MainActivity.java';
const PHONE_JAVA = 'android/app/src/main/java/com/starfalldescent/app/MainActivity.java';

test('12.38.1 version everywhere (12.37.1 TV fix carried forward)', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.38.1');
  for (const g of ['android/app/build.gradle', 'androidtv/app/build.gradle']) {
    assert.match(read(g), /versionCode 12381/);
    assert.match(read(g), /versionName '12\.38\.1'/);
  }
});

test('TV: single toggleRadio definition, after dispatchKeyEvent closes', () => {
  const java = read(TV_JAVA);
  const defs = java.match(/private void toggleRadio\(\)/g) || [];
  assert.equal(defs.length, 1, 'exactly one toggleRadio definition');
  const dispatch = java.indexOf('public boolean dispatchKeyEvent(KeyEvent event)');
  const toggle = java.indexOf('private void toggleRadio()');
  assert.ok(dispatch > -1 && toggle > dispatch, 'toggleRadio follows dispatchKeyEvent');
  // dispatchKeyEvent must actually close before toggleRadio starts
  // (the commented-out brace was what made toggleRadio an illegal start).
  assert.match(java.slice(dispatch, toggle), /return super\.dispatchKeyEvent\(event\);\s*\}\s*$/,
    'dispatchKeyEvent closes before toggleRadio');
});

test('TV: MENU/SETTINGS/GUIDE/INFO reveal the radio / server bar', () => {
  const java = read(TV_JAVA);
  const branch = java.match(
    /if \(code == KeyEvent\.KEYCODE_MENU \|\| code == KeyEvent\.KEYCODE_SETTINGS \|\| code == KeyEvent\.KEYCODE_GUIDE \|\| code == KeyEvent\.KEYCODE_INFO\) \{([\s\S]*?)\n {8}\}/);
  assert.ok(branch, 'MENU/SETTINGS/GUIDE/INFO branch exists as real code, not a comment');
  assert.match(branch[1], /event\.getAction\(\) == KeyEvent\.ACTION_UP/);
  assert.match(branch[1], /if \(barVisible\(\)\) hideBarNow\(\); else revealControls\(true\);/,
    'keys toggle the radio / server bar, focusing it when revealed');
  assert.match(branch[1], /return true;/, 'key consumed');
});

test('TV: WebSettings calls are live code, not swallowed by a comment', () => {
  const java = read(TV_JAVA);
  for (const call of ['ws.setOffscreenPreRaster(true)', 'ws.setAllowFileAccess(false)',
    'ws.setAllowContentAccess(false)', 'ws.setAllowFileAccessFromFileURLs(false)',
    'ws.setAllowUniversalAccessFromFileURLs(false)']) {
    const line = java.split('\n').find(l => l.includes(call));
    assert.ok(line, `${call} present`);
    assert.ok(!line.slice(0, line.indexOf(call)).includes('//'),
      `${call} is not after a // comment`);
  }
});

test('no comment-swallow pattern in either MainActivity', () => {
  // A `//` comment must never contain code: no statements, braces, or
  // calls after it on the same line. String literals are stripped first
  // so "http://…" addresses do not look like comments.
  for (const file of [TV_JAVA, PHONE_JAVA]) {
    read(file).split('\n').forEach((raw, i) => {
      const line = raw.replace(/"(?:\\.|[^"\\])*"/g, '""');
      const at = line.indexOf('//');
      if (at < 0) return;
      const comment = line.slice(at + 2);
      assert.doesNotMatch(comment, /[;{}]|\bif\s*\(|\breturn\b|\b\w+\.\w+\s*\(/,
        `${file}:${i + 1} comment swallows code: ${raw.trim()}`);
    });
  }
});
