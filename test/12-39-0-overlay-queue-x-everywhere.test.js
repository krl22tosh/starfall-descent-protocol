/* 12.39.0 — Karl playtest review + TV videos: overlays stacked
   (WARP LANES + tech unlock + Galactic Chronicle covering map),
   all menus need an X, fleet labels overlap narrow, reactor
   instructions duplicated, GM roster empty + build 12.16.0 stale. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('12.39.0 version everywhere', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.39.0');
  assert.match(read('android/app/build.gradle'), /versionCode 12390/);
  assert.match(read('android/app/build.gradle'), /versionName '12\.39\.0'/);
  assert.match(read('androidtv/app/build.gradle'), /versionCode 12390/);
  assert.match(read('androidtv/app/build.gradle'), /versionName '12\.39\.0'/);
});

test('TV: one overlay card at a time, queued, X/Back dismiss', () => {
  const tv = read('public/tv.js');
  assert.match(tv, /ONE overlay card at a time/);
  assert.match(tv, /function dismissOverlay\(\)/);
  assert.match(tv, /function ovBlocked\(\)/);
  // tech + achievement + recap enqueue, never direct-show
  assert.match(tv, /bannerQ\.push\(\{ kind: 'tech'/);
  assert.match(tv, /bannerQ\.push\(\{ kind: 'ach'/);
  assert.match(tv, /bannerQ\.push\(\{ kind: 'recap'/);
  assert.doesNotMatch(tv, /\$\('techToast'\)\.classList\.add\('show'\)/);
  assert.doesNotMatch(tv, /\$\('achToast'\)\.classList\.add\('show'\)/);
  // Back/Escape dismisses overlay first
  assert.match(tv, /if \(ovCurrent\) \{ e\.preventDefault\(\); dismissOverlay\(\); \}/);
  for (const p of ['public/index.html', 'public/browsertv.html']) {
    const html = read(p);
    assert.equal((html.match(/data-ov-close/g) || []).length, 4, p + ' banner/tech/ach/recap X');
    assert.match(html, /id="councilClose"/);
    assert.match(html, /id="surgeClose"/);
    assert.match(html, /id="ovQueue"/);
  }
  const css = read('public/tv-ui.css');
  assert.match(css, /\.ov-x\{/);
  assert.match(css, /#banner\{top:15%/);
});

test('phone: X on every menu/panel', () => {
  const html = read('public/play.html'), js = read('public/play.js');
  for (const id of ['tutClose', 'sheetClose', 'surgeHide', 'narrClose', 'mhClose'])
    assert.match(html, new RegExp('id="' + id + '"'), id);
  assert.match(html, /class="rail-close"/);
  assert.match(js, /map-action-close/); // location panel X
  assert.match(js, /id="battleHide"/);
  assert.match(js, /id="councilHide"/);
  assert.match(js, /dismissDiplomacyNow" class="panel-x"/);
  assert.match(js, /cache-card[\s\S]{0,120}panel-x/);
  assert.match(read('public/play-ui.css'), /\.panel-x\{/);
});

test('fleet labels declutter narrow widths (phone + TV stagger)', () => {
  const js = read('public/play.js'), tv = read('public/tv.js');
  assert.match(js, /deferred fleet labels: stagger\/hide/);
  assert.match(js, /CW < 520 \? 8 : 16/);
  assert.match(tv, /stagger before dropping/);
  assert.match(tv, /W < 900 \? 16/);
});

test('reactor/surge: single compact instruction', () => {
  const js = read('public/play.js');
  assert.match(js, /one instruction only: canvas howto/);
  assert.match(js, /sgDesc'\)\.style\.display = sgGame \? 'none'/);
});

test('GM: live build version + roster auto-load retry, no 12.16.0', () => {
  const gm = read('public/gm.html');
  assert.doesNotMatch(gm, /12\.16\.0/);
  assert.match(gm, /id="gmBuild"/);
  assert.match(gm, /fetch\('\/healthz'/);
  assert.match(gm, /gmRosterRetry/);
  assert.match(gm, /setInterval\(gmLoadRoster,30000\)/);
});

test('first-turn guidance strip + compact chronicle ticker', () => {
  assert.match(read('public/play.html'), /id="firstTurnGuide"/);
  assert.match(read('public/play.js'), /FIRST TURN/);
  assert.match(read('public/play.js'), /FOUND SETTLEMENT · 4 END TURN/);
  const tv = read('public/tv.js');
  assert.match(tv, /tk.children.length > 3/);
});

test('Shield minimap D-pad trap: arrows leave, OK aims, Back escapes', () => {
  const tv = read('public/tv.js'), html = read('public/browsertv.html');
  const java = read('androidtv/app/src/main/java/com/starfalldescent/tv/MainActivity.java');
  assert.match(tv, /mmAiming = false/);
  assert.match(tv, /any arrow leaves the minimap/);
  assert.match(tv, /OK enters aim/);
  assert.match(tv, /window\.__tvBack/);
  assert.doesNotMatch(tv, /cur === 'minimapBtn' && key === 'ArrowLeft' && !mmCursor/);
  assert.match(html, /UNIVERSE · OK AIM/);
  assert.match(java, /__tvBack/);
});
