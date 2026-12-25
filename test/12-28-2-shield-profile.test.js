'use strict';
/* 12.28.2 — Karl: "Can we make use of the Nvidia Shields graphics card"
   (projector stays lean). Device-tier profiles: Shield-class HIGH + 3D +
   native-DPR GPU layers; projector/unknown TV lean MEDIUM/2D; browser
   unchanged; stored user choices always win. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const DP = require('../public/device-profile');

test('12.28.2 classification: Shield high, projector lean, browser browser', () => {
  // Native bridge identity (Shield TV 2019: model SHIELD Android TV, darcy)
  assert.equal(DP.classify({ native: true, model: 'SHIELD Android TV', manufacturer: 'NVIDIA', device: 'darcy', hardware: 'tegra' }).tier, 'high');
  assert.equal(DP.classify({ native: true, model: 'NVIDIA SHIELD TV Pro', device: 'foster' }).tier, 'high');
  // Web fallbacks: UA / WebGL renderer
  assert.equal(DP.classify({ native: true, userAgent: 'Mozilla/5.0 (Linux; Android TV 11; SHIELD Android TV)' }).tier, 'high');
  assert.equal(DP.classify({ native: true, glRenderer: 'NVIDIA Tegra X1' }).tier, 'high');
  // HY300-class projector: modest RAM/cores, no Shield tells -> lean
  assert.equal(DP.classify({ native: true, model: 'HY300Pro', manufacturer: 'askey', totalMemMb: 954, hardwareConcurrency: 4 }).tier, 'lean');
  // Unknown TV box with no info stays lean (safe default)
  assert.equal(DP.classify({ native: true }).tier, 'lean');
  // Strong unknown TV box earns high on headroom alone
  assert.equal(DP.classify({ native: true, model: 'Bravia', totalMemMb: 3072, hardwareConcurrency: 4 }).tier, 'high');
  // Desktop browser unchanged
  assert.equal(DP.classify({ native: false, userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome' }).tier, 'browser');
});

test('12.28.2 profile defaults: high uses GPU, lean stays lean', () => {
  const hi = DP.defaultsFor('high'), lean = DP.defaultsFor('lean'), br = DP.defaultsFor('browser');
  assert.equal(hi.q, 2, 'Shield starts HIGH');
  assert.equal(hi.mode, 'diorama', 'Shield defaults DETAIL diorama on');
  assert.equal(hi.d3DprCap, 2, '3D layer at native DPR (was 1.5 upscale blur)');
  assert.ok(hi.spacefxDprCap > 1, 'backdrop shader cap raised on Shield');
  assert.equal(lean.q, 1, 'projector starts MEDIUM');
  assert.equal(lean.mode, 'flat', 'projector defaults DETAIL flat');
  assert.equal(lean.d3DprCap, 1.5);
  assert.equal(lean.spacefxDprCap, 1);
  assert.equal(br.q, 2); assert.equal(br.mode, 'flat', 'browser defaults flat (Phase 1 gate)');
});

test('12.28.2 stored user choice always wins over profile', () => {
  assert.equal(DP.resolveQuality('low', 'high', false), 0, 'Shield user picked LOW');
  assert.equal(DP.resolveQuality('high', 'lean', false), 2, 'projector user picked HIGH');
  assert.equal(DP.resolveQuality('auto', 'high', false), 2);
  assert.equal(DP.resolveQuality('auto', 'lean', false), 1);
  assert.equal(DP.resolveQuality('auto', 'high', true), 1, 'reduced motion caps auto');
  assert.equal(DP.resolveMode('2d', 'high'), 'flat', 'Shield user toggled 2D (migrates)');
  assert.equal(DP.resolveMode('3d', 'lean'), 'diorama', 'projector user toggled 3D (migrates)');
  assert.equal(DP.resolveMode('flat', 'high'), 'flat');
  assert.equal(DP.resolveMode('diorama', 'lean'), 'diorama');
  assert.equal(DP.resolveMode(null, 'high'), 'diorama');
  assert.equal(DP.resolveMode(null, 'lean'), 'flat');
  assert.equal(DP.resolveMode(null, 'browser'), 'flat');
});

test('12.28.2 wiring: bridge, script order, caps, fps/profile readout', () => {
  const java = read('androidtv/app/src/main/java/com/starfalldescent/tv/MainActivity.java');
  assert.match(java, /@JavascriptInterface public String deviceInfo\(\)/, 'bridge exposes deviceInfo');
  assert.match(java, /Build\.MODEL/); assert.match(java, /getMemoryClass/);
  for (const html of ['public/index.html', 'public/browsertv.html']) {
    const s = read(html);
    assert.ok(s.indexOf('/device-profile.js') > -1 &&
      s.indexOf('/device-profile.js') < s.indexOf('/spacefx.js') &&
      s.indexOf('/device-profile.js') < s.indexOf('/tv.js'), `${html} loads profile first`);
  }
  assert.match(read('public/starfall3d.js'), /api\.setDprCap/, '3D cap adjustable');
  assert.match(read('public/spacefx.js'), /api\.setDprCap/, 'spacefx cap adjustable');
  const tv = read('public/tv.js');
  assert.match(tv, /PROFILE\.label/, 'display panel shows profile');
  assert.match(tv, /FPS/, 'display panel shows fps');
  assert.match(tv, /setDprCap\(hi \? PROFILE\.defaults\.d3DprCap : 1\.5\)/, 'native cap only high+HIGH');
});

test('12.28.2 versions track across server and apps', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.31.0');
  for (const mod of ['android', 'androidtv']) {
    const gradle = read(`${mod}/app/build.gradle`);
    assert.match(gradle, /versionName '12\.31\.0'/, mod);
    assert.match(gradle, /versionCode 12310/, mod);
  }
});
