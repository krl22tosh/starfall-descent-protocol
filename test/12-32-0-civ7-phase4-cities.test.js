'use strict';
/* 12.32.0 — Civ VII Phase 4: cities sprawl.
 * Tier 1-6 city rendering from real buildingSites/districts, district
 * silhouettes per building type, sprawl spreading to neighbouring hexes
 * as tier rises (couch-readable), orbital rings, city light fields, city
 * banners (name + tier pips + production), phone city-planner art parity
 * (play.js drawSettlement + planner preview matches TV). Static districts
 * baked; lights/traffic live quality-gated; 20-city rebuild measured
 * headless; ≤3 layers, lean/Shield, DETAIL, universe, reduced motion. */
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

const city = (tier, extra = {}) => ({ id: 'c' + tier, name: 'New Hope', q: 30, r: 30,
  tier, pop: 3 + tier, capital: tier >= 5, territoryRadius: Math.min(3, 1 + Math.floor(tier / 2)),
  buildings: ['lab', 'foundry', 'farm', 'shipyard'].slice(0, Math.min(4, tier)),
  buildingSites: [{ id: 'lab', q: 31, r: 30, level: 2 }, { id: 'foundry', q: 30, r: 31, level: 1 }],
  production: { credits: 6, alloys: 5, food: 5, research: 4, deposits: {} },
  queue: [], hp: 100, maxHp: 100, ownerPid: 'p1', ...extra });

test('12.32.0 tier 1-6 art: sprawl, lights, rings grow with tier', () => {
  const arts = [1, 2, 3, 4, 5, 6].map(t => ART.cityTierArt(t, 3 + t, t, 3));
  for (let i = 1; i < 6; i++) {
    assert.ok(arts[i].sprawlCells > arts[i - 1].sprawlCells, `sprawl cells t${i + 1}`);
    assert.ok(arts[i].lightRadius > arts[i - 1].lightRadius, `light radius t${i + 1}`);
    assert.ok(arts[i].lightCount > arts[i - 1].lightCount, `lights t${i + 1}`);
    assert.ok(arts[i].skyline >= arts[i - 1].skyline, `skyline t${i + 1}`);
  }
  assert.equal(arts[0].station, true, 'tier1 orbital station');
  assert.equal(arts[0].sprawlCells, 0, 'tier1 no ground sprawl');
  assert.equal(arts[1].rings.length, 0, 'tier2 dome cluster, no ring yet');
  assert.ok(arts[2].rings.length >= 1 && arts[2].rings[0].arc < 6.29, 'tier3 ring segment');
  assert.ok(arts[3].rings[0].arc >= 6.29, 'tier4 full orbital ring');
  assert.ok(arts[4].rings.length >= 2 && arts[4].beacon, 'tier5 secondary ring + beacon');
  assert.ok(arts[5].jewel && arts[5].rings.length >= 3, 'tier6 Planetopia jewel + ring system');
  assert.deepEqual(arts.map(a => a.name), ['Orbital Space Station', 'Planetary Colony',
    'Planetary City', 'Metropolis', 'Megalopolis', 'Planetopia']);
  assert.equal(ART.cityTierArt(99, 1, 0, 1).tier, 6, 'tier clamped');
  assert.equal(ART.cityTierArt(0, 1, 0, 1).tier, 1);
});

test('12.32.0 sprawl uses real buildingSites, filler spreads seeded', () => {
  const low = ART.sprawlCells(city(2));
  const high = ART.sprawlCells(city(6));
  assert.deepEqual(low.sites.map(x => x.id), ['lab', 'foundry'], 'real sites exact');
  assert.ok(low.sites.every(x => x.real));
  assert.ok(high.filler.length > low.filler.length, 'sprawl spreads as tier rises');
  assert.ok(high.filler.every(x => !x.real && x.alpha > 0 && x.alpha < 1),
    'filler is light spill, never claims a district');
  assert.ok(high.filler.every(x => ART.hexDist(30, 30, x.q, x.r) === x.dist && x.dist >= 1 && x.dist <= 3));
  assert.ok(!high.cells.some(x => x.q === 30 && x.r === 30), 'centre reserved');
  const keys = high.cells.map(x => x.q + ',' + x.r);
  assert.equal(new Set(keys).size, keys.length, 'no doubled hexes');
  assert.deepEqual(ART.sprawlCells(city(6)), high, 'deterministic seeded, no flicker');
  assert.equal(ART.sprawlCells(city(1)).filler.length, 0, 'station: no ground sprawl');
});

test('12.32.0 district silhouettes distinct per building type', () => {
  const kinds = {};
  for (const id of Object.keys(E.BUILD)) {
    const d = ART.districtArt(id);
    assert.ok(d.kind && d.color && d.glyph, id);
    assert.ok(ART.BUILDING[id], `${id} has a district colour`);
    kinds[d.kind] = (kinds[d.kind] || 0) + 1;
  }
  assert.ok(Object.keys(kinds).length >= 7, `silhouette families: ${Object.keys(kinds)}`);
  assert.equal(ART.districtArt('lab').kind, 'spire');
  assert.equal(ART.districtArt('foundry').kind, 'stacks');
  assert.equal(ART.districtArt('farm').kind, 'dome');
  assert.equal(ART.districtArt('shipyard').kind, 'gantry');
  assert.equal(ART.districtArt('defense').kind, 'turret');
  assert.equal(ART.districtArt('precursor_archive').kind, 'archive');
  assert.notEqual(ART.districtArt('lab').height, ART.districtArt('farm').height);
  // every silhouette actually draws (recording ctx)
  let ops = 0;
  const g = new Proxy({}, { get: (t, k) => k === 'createLinearGradient' || k === 'createRadialGradient'
    ? () => ({ addColorStop() {} }) : (() => { ops++; }), set: () => true });
  for (const id of ['lab', 'foundry', 'farm', 'shipyard', 'defense', 'commsHub',
    'precursor_archive', 'embassy', 'shieldDome', 'extractor']) {
    const before = ops;
    ART.drawDistrict(g, 0, 0, 40, id, { level: 3, seedQ: 1, seedR: 2, ghost: id === 'lab' });
    assert.ok(ops > before + 5, `${id} silhouette draws`);
  }
  for (let t = 1; t <= 6; t++) {
    const before = ops;
    ART.drawCityCore(g, 0, 0, 40, city(t), { color: '#63eaff', capital: t >= 5, time: 1, fancy: true });
    assert.ok(ops > before + 10, `tier ${t} core draws`);
  }
});

test('12.32.0 city banner: name + tier pips + production', () => {
  assert.equal(ART.cityBanner(city(3)).text, 'NEW HOPE ●●●○○○ ⬢+20');
  assert.equal(ART.cityBanner(city(6, { queue: [{ progress: 3, required: 6 }] })).text,
    'NEW HOPE ●●●●●● ⚙50%', 'queue production wins');
  assert.equal(ART.cityBanner(city(1, { production: {} })).pips, '●○○○○○');
  const tv = read('public/tv.js'), play = read('public/play.js');
  assert.match(tv, /ART\.cityBanner\(c\)/, 'TV banner');
  assert.match(play, /ART\.cityBanner\(c\)/, 'phone banner parity');
  assert.match(tv, /pri: c\.capital \? 9 : 7/, 'banner in label-manager priority (12.36.0: raised so city names win collisions)');
  assert.match(tv, /pct < 1 \|\| eff >= 18/, 'HP bar only damaged/action zoom');
});

test('12.32.0 lights/traffic quality-gated, reduced-motion safe', () => {
  assert.deepEqual(ART.QUALITY.map(q => q.cityLights), [6, 14, 26]);
  assert.deepEqual(ART.QUALITY.map(q => q.cityTraffic), [0, 3, 6], 'LOW no traffic');
  const lights = ART.cityLights(city(6), 26);
  assert.equal(lights.length, 26);
  assert.deepEqual(ART.cityLights(city(6), 26), lights, 'seeded stable');
  assert.ok(lights.every(l => Math.hypot(l.dx, l.dy) < 3.6), 'inside light field');
  const parked = ART.trafficSpecks(city(6), 6, 99, true);
  assert.deepEqual(ART.trafficSpecks(city(6), 6, 0, true), parked, 'reduced motion parked');
  assert.notDeepEqual(ART.trafficSpecks(city(6), 6, 5, false), parked, 'traffic moves');
  const tv = read('public/tv.js');
  assert.match(tv, /Q\(\)\.cityLights/, 'live lights gated');
  assert.match(tv, /Q\(\)\.cityTraffic > 0/, 'traffic gated');
  assert.match(tv, /REDUCED \? 0 : T/, 'core motion respects reduced');
  // static districts baked, not per-frame
  const bake = tv.slice(tv.indexOf('function buildStatic'), tv.indexOf('function drawColony'));
  assert.match(bake, /ART\.drawDistrict\(g, p\.x, p\.y, size, id/, 'district bake');
  assert.match(bake, /city sprawl bake/, 'sprawl filler + light field baked');
  assert.match(bake, /vis\.has\(SFx\.key\(cell\.q, cell\.r\)\)/, 'sprawl fog-gated');
});

test('12.32.0 phone planner parity: settlement, preview, ghost', () => {
  const play = read('public/play.js'), tv = read('public/tv.js');
  assert.match(play, /ART\.drawCityCore\(g, x, y, s, c/, 'drawSettlement uses TV core art');
  assert.match(tv, /ART\.drawCityCore\(ctx, x, y, s, c/, 'TV drawColony same core');
  assert.match(play, /function drawCityPlannerPreview/, 'planner preview');
  assert.match(play, /id="cityPlannerPreview"/, 'planner preview canvas in sheet');
  assert.match(play, /drawCityPlannerPreview\(\$\('cityPlannerPreview'\), col\)/);
  assert.match(play, /ghost: true/, 'placement ghost = exact district silhouette');
  assert.match(play, /validBuildingHex\(city, placementMode, pos, t\)/,
    'placement preview uses placementMode (was undefined mode)');
  assert.match(play, /ART\.sprawlCells\(c\)/, 'phone sprawl filler parity');
  assert.match(play, /ART\.drawDistrict\(g, p\.x, p\.y, s, id/, 'phone district tiles parity');
});

test('12.32.0 TV renders 20-city sprawl state, rebuild measured (harness)', () => {
  const g = E.createGame(12345, [{ name: 'Karl', class: 'Vanguard' }], {});
  G.applyToGame(g, G.generate({ seed: 12345 }));
  const state = E.publicState(g);
  // late-game stress: 20 cities tiers 1-6 with real district sites/tiles
  const systems = Object.entries(state.tiles).filter(([, t]) => t.t === 'system').slice(0, 20);
  assert.ok(systems.length >= 10, 'seeded systems for stress cities');
  state.colonies = systems.map(([k], i) => {
    const [q, r] = k.split(',').map(Number), tier = 1 + (i % 6);
    return { ...city(tier), id: 'stress' + i, name: 'City ' + i, q, r,
      capital: i === 0, ownerPid: state.players[0].id,
      buildingSites: [{ id: 'lab', q: q + 1, r, level: 2 }, { id: 'foundry', q, r: r + 1, level: 1 }],
      buildings: ['lab', 'foundry', 'farm', 'shipyard', 'defense', 'market'].slice(0, tier) };
  });
  for (const c of state.colonies) for (const site of c.buildingSites) {
    const k = site.q + ',' + site.r;
    if (state.tiles[k]) state.tiles[k].cityBuilding = { buildingId: site.id, cityId: c.id, level: site.level };
  }
  state.vis = Object.keys(state.tiles);
  const t0 = Date.now();
  const auto = createTvHarness(state, {});
  auto.sendState(state); auto.frames(30);
  const ms = Date.now() - t0;
  assert.ok(auto.log.ops > 1000, '20-city sprawl baked + drawn');
  assert.ok(ms < 5000, `20-city bake+30 frames headless ${ms}ms (recording ctx, not device fps)`);
  const texts = auto.log.texts.map(t => t.text);
  assert.ok(texts.some(t => /●/.test(t)), 'city banner pips rendered');
  const low = createTvHarness(state, { storage: { sfTvGfx: 'low' } });
  low.sendState(state); low.frames(20);
  assert.ok(low.log.ops > 500, 'LOW lean projector still renders cities');
  assert.ok(low.log.canvases.length < auto.log.canvases.length, 'LOW single bake');
  const reduced = createTvHarness(state, { reducedMotion: true });
  reduced.sendState(state); reduced.frames(20);
  assert.ok(reduced.log.ops > 500, 'reduced-motion cities render');
  const universe = createTvHarness(state, { storage: { sfTvView: 'universe' } });
  universe.sendState(state); universe.frames(15);
  assert.ok(universe.log.texts.map(t => t.text).includes('THE REACH'), 'universe intact');
  assert.match(read('public/tv.js'), /Planetopia a jewel/, 'universe jewel nodes');
  assert.equal(DP.defaultsFor('lean').mode, 'flat', 'DETAIL lean intact');
  assert.equal(DP.defaultsFor('high').mode, 'diorama', 'DETAIL Shield intact');
  assert.match(read('public/tv.js'), /no new fullscreen DOM layer \(layers ≤ 3\)/);
});

test('12.32.0 versions track across server and apps', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.36.0');
  for (const mod of ['android', 'androidtv']) {
    const gradle = read(`${mod}/app/build.gradle`);
    assert.match(gradle, /versionCode 12360/, mod);
    assert.match(gradle, /versionName '12\.36\.0'/, mod);
  }
});
