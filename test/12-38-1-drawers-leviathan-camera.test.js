/* 12.38.1 — Karl phone: COMMAND/ORDERS dead taps, Leviathan camera
   stealing during his turn, Leviathan red-square sprite. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ART = require('../public/art.js');

test('12.39.0 version everywhere', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.39.0');
  for (const g of ['android/app/build.gradle', 'androidtv/app/build.gradle']) {
    assert.match(read(g), /versionCode 12390/);
    assert.match(read(g), /versionName '12\.39\.0'/);
  }
});

test('COMMAND/ORDERS: rails above cards, toast click-through, drawer beats HIDE HUD', () => {
  const css = read('public/play-ui.css'), html = read('public/play.html');
  assert.match(css, /\.map-mobile-rails\{z-index:70\}/);
  assert.match(css, /#toast\{pointer-events:none\}/);
  assert.match(css, /body\.hud-hidden \.map-mobile-rails\{display:flex!important\}/);
  assert.match(html, /id="openLeftRail"[^>]*>☰ COMMAND/);
  assert.match(html, /id="openRightRail"[^>]*>ORDERS/);
  assert.match(html, /hud-hidden'\)\)\{document\.body\.classList\.remove\('hud-hidden'\)/,
    'opening a drawer clears HIDE HUD');
  assert.match(html, /toggle\('left'\)/); assert.match(html, /toggle\('right'\)/);
});

test('camera: events never steal map by default, FOLLOW opt-in, first doom only', () => {
  const js = read('public/play.js'), html = read('public/play.html');
  assert.match(html, /id="followToggle"[^>]*aria-pressed="false"/);
  assert.match(js, /sfFollowCam/);
  assert.match(js, /if\(followCam\|\|firstDoom\)/);
  assert.doesNotMatch(js, /centerOn\(f\.q,f\.r\);sel=\{q:f\.q,r:f\.r\}/,
    'camera events must not steal selection');
  assert.match(js, /camToastAt\[f\.event\]=nowMs/, 'repeat toasts throttled');
});

test('leviathan sprite fits atlas cell, transparent, in-hex scale, HP label', () => {
  const art = ART.unitArt({ type: 'leviathan', owner: 'leviathan' });
  assert.equal(art.id, 'leviathan');
  assert.ok(art.scale <= 1.65, `scale ${art.scale} sits in hex`);
  const fills = [];
  const ctx = new Proxy({}, { get: (t, k) => {
    if (k === 'createLinearGradient') return () => ({ addColorStop() {} });
    if (typeof k === 'string') return t[k] ?? (() => {});
    return undefined;
  }, set: (t, k, v) => { t[k] = v; if (k === 'fillStyle') fills.push(v); return true; } });
  const canvas = { width: 128, height: 128, getContext: () => ctx };
  const atlas = ART.createUnitAtlas(() => canvas, { cell: 128, glow: true });
  const sprite = atlas.get(art, '#ff3b5c', true);
  assert.ok(sprite.sfFit < 1, 'big art is fit-scaled into the cell');
  const extent = 128 * .32 * sprite.sfFit * art.scale * 1.35;
  assert.ok(extent < 64, `sprite extent ${extent.toFixed(1)}px < half cell (no red square clip)`);
  const js = read('public/play.js');
  assert.match(js, /VOID LEVIATHAN\$\{hp\}/, 'readable name+HP label');
  assert.match(read('public/art.js'), /menacing dark body/);
});
