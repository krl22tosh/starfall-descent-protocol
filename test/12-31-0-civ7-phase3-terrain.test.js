'use strict';
/* 12.31.0 — Civ VII Phase 3: terrain diorama.
 * Hex-line fade by zoom, nebula clusters bleeding across hexes + slow
 * drift, asteroid ridge belts, system depth (orbit rings, orbiting
 * moons/planets, parallax), deep-void treatment, black-hole/hazard art,
 * territory soft glowing breathing border (baked border layer + alpha
 * breathing), fog edge softening. Layered bakes (terrain / nebula /
 * border, labels live), spacefx backdrop tint per galaxy hue.
 * Perf §4: breathing/drift = layer alpha/offset only, no new fullscreen
 * DOM layer (≤3), shadowBlur baked only, reduced-motion respected,
 * lean projector vs Shield HIGH profiles + DETAIL DIORAMA/FLAT intact,
 * universe view (Phase 2) intact. Karl merges + couch-tests. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const ART = require('../public/art');
const DP = require('../public/device-profile');
const E = require('../engine');
const G = require('../galaxy');
const { createTvHarness } = require('./helpers/tv-harness');

test('12.31.0 hex lines fade out as zoom increases', () => {
  assert.ok(ART.hexLineAlpha(5) > ART.hexLineAlpha(12));
  assert.ok(ART.hexLineAlpha(12) > ART.hexLineAlpha(18));
  assert.ok(ART.hexLineAlpha(18) > ART.hexLineAlpha(24));
  assert.equal(ART.hexLineAlpha(30), 0, 'gone at action altitude');
  assert.equal(ART.hexLineAlpha(60), 0);
  assert.ok(ART.hexLineAlpha(8) <= .3, 'faint chart line at galaxy altitude');
  const tv = read('public/tv.js');
  assert.match(tv, /ART\.hexLineAlpha\(effPx\)/, 'tv bakes with the fade');
  assert.doesNotMatch(tv, /rgba\(70,150,195,\.42\)/, 'old hard hex stroke retired');
});

test('12.31.0 nebula clusters bleed across hexes, hue follows galaxy', () => {
  const puffs = ART.nebulaPuffs(10, 20, 285, 3);
  assert.equal(puffs.length, 3);
  assert.ok(puffs.every(p => p.rad > .866), 'puff radius exceeds hex inradius: bleeds');
  assert.deepEqual(ART.nebulaPuffs(10, 20, 285, 3), puffs, 'seeded, stable frame-to-frame');
  assert.match(puffs[0].color, /hsla\(285,/);
  assert.match(ART.nebulaPuffs(10, 20, 32, 3)[0].color, /hsla\(32,/, 'amber galaxy, amber nebula');
  assert.equal(ART.nebulaPuffs(1, 2, 190, 2).length, 2, 'LOW puff count');
  const tv = read('public/tv.js');
  assert.match(tv, /ART\.nebulaPuffs\(tl\.q, tl\.r, hue, Q\(\)\.nebulaPuffs\)/);
  assert.doesNotMatch(tv, /hexPath\(g, p\.x, p\.y, size \* \.96\); g\.clip\(\); for \(let i = 0; i < 3/,
    'nebula no longer clipped per hex');
});

test('12.31.0 asteroid belts are ridges along a spine', () => {
  const ridge = ART.ridgeRocks(5, 5, 0.7, 7);
  assert.equal(ridge.angle, 0.7, 'spine follows belt neighbours');
  assert.equal(ridge.rocks.length, 7);
  assert.ok(ridge.rocks[0].u < -0.6 && ridge.rocks.at(-1).u > 0.6, 'rocks span the hex along the spine');
  assert.ok(ridge.rocks.every(r => Math.abs(r.v) < .25), 'rocks hug the spine, not a scatter');
  assert.deepEqual(ART.ridgeRocks(5, 5, 0.7, 7), ridge, 'seeded');
  assert.equal(ART.ridgeRocks(5, 5, NaN, 5).rocks.length, 5, 'LOW rock count, seeded angle');
  const tv = read('public/tv.js');
  assert.match(tv, /ridge shadow band/, 'drop shadow baked');
  assert.match(tv, /rim light/, 'lit-side rim baked');
});

test('12.31.0 system depth: richness scale, orbits, parallax', () => {
  const poor = ART.systemDepth(3, 4, 0, 'rocky');
  const rich = ART.systemDepth(3, 4, 5, 'gas');
  assert.ok(rich.planetScale > poor.planetScale, 'rich systems look bigger');
  assert.equal(poor.orbits.length, 1);
  assert.equal(rich.orbits.length, 2, 'rich/gas systems get a second orbiting body');
  assert.ok(rich.parallax > 0 && rich.parallax < .05, 'slight parallax vs terrain');
  const tv = read('public/tv.js');
  assert.match(tv, /ART\.systemDepth\(tl\.q, tl\.r, t\.r, t\.s\.k\)/, 'baked rings use richness');
  assert.match(tv, /depth\.orbits\.slice\(0, Q\(\)\.moons\)/, 'live moons quality-gated');
  assert.match(tv, /cam\.x - mc\.x\) \* depth\.parallax/, 'parallax against camera drift');
});

test('12.31.0 breathing border + drift are alpha/offset only, motion-safe', () => {
  // ~4s period, ±15%: alpha oscillates inside [.85, 1]
  const samples = [0, .5, 1, 1.5, 2, 2.5, 3, 3.5].map(t => ART.borderBreath(t, { amplitude: .15 }));
  assert.ok(Math.min(...samples) >= .849 && Math.max(...samples) <= 1);
  assert.ok(Math.max(...samples) - Math.min(...samples) > .1, 'actually breathes');
  assert.equal(ART.borderBreath(1, { amplitude: .15, reduced: true }), 1, 'reduced motion: steady');
  assert.equal(ART.borderBreath(1, { amplitude: 0 }), 1, 'LOW: steady');
  const d = ART.driftOffset(7.5, { driftPx: 3 });
  assert.ok(Math.abs(d.x) <= 3 && Math.abs(d.y) <= 3, 'drift bounded ±3px on MEDIUM');
  assert.deepEqual(ART.driftOffset(7.5, { driftPx: 3, reduced: true }), { x: 0, y: 0 });
  assert.deepEqual(ART.driftOffset(7.5, { driftPx: 0 }), { x: 0, y: 0 }, 'LOW: no drift');
  const tv = read('public/tv.js');
  assert.match(tv, /blit\(statViewBorder, 0, 0, breath\)/, 'border breathing = layer alpha');
  assert.match(tv, /blit\(statViewNeb, drift\.x, drift\.y, 1\)/, 'nebula drift = layer offset');
  assert.match(tv, /Territory soft glowing border, baked into its own layer/);
  assert.match(tv, /contested/, 'contested edges clash-tinted');
  assert.equal(ART.territoryWash(false), '38', '~22% wash');
  assert.ok(parseInt(ART.territoryWash(true), 16) > parseInt(ART.territoryWash(false), 16),
    'capital core brighter');
});

test('12.31.0 void, black hole, hazard, fog shape language', () => {
  let stars = 0;
  for (let q = 0; q < 40; q++) for (let r = 0; r < 40; r++) if (ART.voidStar(q, r)) stars++;
  assert.ok(stars > 40 && stars < 320, `sparse cold stars (${stars}/1600)`);
  assert.deepEqual(ART.voidStar(9, 9), ART.voidStar(9, 9), 'seeded');
  const bh = ART.blackHoleArt(4, 4);
  assert.equal(bh.rings.length, 3, 'accretion disc rings');
  assert.ok(bh.lensR > bh.coreR, 'lensing ring outside black core');
  assert.equal(ART.hazardArt('radiation').symbol, '☢');
  assert.ok(ART.fogAlpha(1) < ART.fogAlpha(0), 'fog feathers beside seen space');
  const tv = read('public/tv.js');
  assert.match(tv, /Deep void treatment: near-black, sparse cold stars, no hex line/);
  assert.match(tv, /lensing ring/, 'black-hole base baked');
  assert.match(tv, /Hazard storm band baked/);
  assert.match(tv, /12\.37\.0 fog \(Karl\): black space with stars/);
  assert.match(tv, /REDUCED \? 0 : T \* \.8/, 'disc rotation respects reduced motion');
});

test('12.31.0 layered bakes + §4 budgets + profiles intact', () => {
  // quality table: LOW single bake/no motion, MEDIUM projector layered, HIGH full
  assert.deepEqual(ART.QUALITY.map(q => q.layeredBake), [false, true, true]);
  assert.deepEqual(ART.QUALITY.map(q => q.driftPx), [0, 3, 4]);
  assert.deepEqual(ART.QUALITY.map(q => q.breathe), [0, .15, .15]);
  assert.deepEqual(ART.QUALITY.map(q => q.cap), [140, 320, 700], 'particle caps unchanged');
  assert.deepEqual(ART.QUALITY.map(q => q.statViewThrottle), [1.0, .8, .35], 'view throttle unchanged');
  // lean projector vs Shield HIGH + DETAIL gate unchanged (Phase 1)
  assert.equal(DP.defaultsFor('lean').mode, 'flat');
  assert.equal(DP.defaultsFor('high').mode, 'diorama');
  const tv = read('public/tv.js');
  assert.match(tv, /nebPool/, 'nebula bake pooled, canvas objects reused');
  assert.match(tv, /borderPool/, 'border bake pooled');
  assert.match(tv, /no new fullscreen DOM layer \(layers ≤ 3\)/);
  assert.match(tv, /LAYERS \$\{layerCount\(\)\}/, 'layer readout intact');
  // shadowBlur in the bake path only for terrain art: buildStatic section
  // carries the baked glows; frame blits set alpha/offset, never shadowBlur
  const frame = tv.slice(tv.indexOf('const drift = ART.driftOffset'));
  assert.doesNotMatch(frame.slice(0, 1400), /shadowBlur/, 'no per-frame shadowBlur in layer blits');
});

test('12.31.0 spacefx backdrop tint follows galaxy hue', () => {
  const tint = ART.galaxyTint(32);
  assert.equal(tint.hue, 32);
  assert.ok(tint.vec[0] > tint.vec[2], 'amber hue is warm in RGB');
  assert.ok(ART.galaxyTint(190).vec[2] > ART.galaxyTint(190).vec[0], 'home hue is cool');
  const fx = read('public/spacefx.js');
  assert.match(fx, /uniform vec3 tint/, 'shader tint uniform');
  assert.match(fx, /api\.setGalaxyTint/, 'tv can retint the backdrop');
  assert.match(read('public/tv.js'), /setGalaxyTint\(home\.hue\)/, 'home galaxy hue drives backdrop');
});

test('12.31.0 TV renders diorama + universe view intact (harness)', () => {
  const g = E.createGame(12345, [{ name: 'Karl', class: 'Vanguard' }], {});
  G.applyToGame(g, G.generate({ seed: 12345 }));
  const state = E.publicState(g);

  const auto = createTvHarness(state, {});
  auto.sendState(state); auto.frames(30);
  assert.ok(auto.log.ops > 1000, 'galaxy diorama baked + drawn');
  assert.ok(auto.log.canvases.length >= 8, `layered bake canvases pooled (${auto.log.canvases.length})`);

  const low = createTvHarness(state, { storage: { sfTvGfx: 'low' } });
  low.sendState(state); low.frames(30);
  assert.ok(low.log.canvases.length < auto.log.canvases.length,
    `LOW folds into one bake (${low.log.canvases.length} < ${auto.log.canvases.length} canvases)`);

  const reduced = createTvHarness(state, { reducedMotion: true });
  reduced.sendState(state); reduced.frames(30);
  assert.ok(reduced.log.ops > 1000, 'reduced-motion still renders the diorama');

  const universe = createTvHarness(state, { storage: { sfTvView: 'universe' } });
  universe.sendState(state); universe.frames(20);
  const texts = universe.log.texts.map(t => t.text);
  assert.ok(texts.includes('THE REACH'), 'Phase 2 universe view intact');
  assert.ok(universe.log.ops < auto.log.ops / 4,
    `universe ops ${universe.log.ops} << galaxy ops ${auto.log.ops}`);
});

test('12.31.0 versions track across server and apps', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.37.0');
  for (const mod of ['android', 'androidtv']) {
    const gradle = read(`${mod}/app/build.gradle`);
    assert.match(gradle, /versionCode 12370/, mod);
    assert.match(gradle, /versionName '12\.37\.0'/, mod);
  }
});
