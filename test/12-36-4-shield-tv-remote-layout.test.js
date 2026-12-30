const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('12.39.0 version everywhere', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.39.0');
  for (const g of ['android/app/build.gradle', 'androidtv/app/build.gradle']) {
    assert.match(read(g), /versionCode 12390/);
    assert.match(read(g), /versionName '12\.39\.0'/);
  }
});

test('TV WebView: wide viewport, no stretch, explicit /tv route', () => {
  const java = read('androidtv/app/src/main/java/com/starfalldescent/tv/MainActivity.java');
  assert.match(java, /setUseWideViewPort\(true\)/);
  assert.match(java, /setLoadWithOverviewMode\(false\)/);
  assert.match(java, /setTextZoom\(100\)/);
  assert.match(java, /map\.loadUrl\(serverUrl \+ "tv"\)/);
  assert.doesNotMatch(java, /map\.loadUrl\(serverUrl\);/);
});

test('native bar reachable without a MENU key', () => {
  const java = read('androidtv/app/src/main/java/com/starfalldescent/tv/MainActivity.java');
  for (const k of ['KEYCODE_MENU', 'KEYCODE_SETTINGS', 'KEYCODE_GUIDE']) assert.match(java, new RegExp(k));
});

test('remote focus: rail focused on load, arrows walk menus, panel closes', () => {
  const tv = read('public/tv.js');
  assert.match(tv, /focusId\('railView'\)/);
  assert.match(tv, /railIds = \['railView', 'railDeck', 'dispBtn', 'railJoin', 'railLegend', 'railHud'\]/);
  assert.match(tv, /panelIds = \['dispGfx', 'dispPal', 'dispTxt', 'dispView', 'dispDetail', 'dispClose'\]/);
  assert.match(tv, /first remote press lands on the menu/);
  assert.match(tv, /key === 'Escape'/);
});

test('focus ring visible on :focus, not only :focus-visible', () => {
  const css = read('public/tv-ui.css');
  assert.match(css, /#edgeRail button:focus\{/);
  assert.match(css, /#dispPanel button:focus,/);
  assert.match(css, /#minimapBtn:focus\{/);
});

test('diorama overlay aligns with stage (no screen-space tilt)', () => {
  assert.match(read('public/starfall3d.js'), /tilt=0/);
});
