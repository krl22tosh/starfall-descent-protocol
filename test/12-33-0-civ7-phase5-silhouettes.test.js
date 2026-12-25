'use strict';
/* 12.33.0 — Civ VII Phase 5: unit silhouettes & banners.
 * Karl: "a lot of the unit sprites are very similar to each other and
 * shouldn't be." Silhouette-first: role readable by shape alone for the
 * whole existing roster (34 ship designs, 40 ground units, 9 captain
 * flagship classes, 7 enemy/faction/monster types), faction grammar
 * (Choir organic / Syndicate jagged / Helix rings), sprite atlas bake
 * (per-frame = drawImage + banner), banner system (owner pennant shape
 * + role glyph + HP/shield edge + status pips + flagship star),
 * minimum couch size + shape-coded LOD pips, phone parity via shared
 * art.js drawShipModel, colour-blind palette support, 100-fleet stress
 * headless, ≤3 layers, lean/Shield DETAIL, universe, reduced motion. */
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

const ROSTER = [...Object.keys(E.SHIP_DESIGNS), ...Object.keys(E.GROUND_UNITS),
  ...Object.keys(E.UNITS),
  ...Object.keys(E.CLASSES).map(c => 'flagship_' + c.toLowerCase())];

function recCtx() {
  let ops = 0; const images = [], texts = [];
  const g = new Proxy({}, {
    get: (t, k) => {
      if (k === 'createLinearGradient' || k === 'createRadialGradient')
        return () => ({ addColorStop() {} });
      if (k === 'drawImage') return img => { ops++; images.push(img); };
      if (k === 'fillText') return txt => { ops++; texts.push(String(txt)); };
      if (k === 'measureText') return txt => ({ width: String(txt).length * 6 });
      return () => { ops++; };
    },
    set: () => true
  });
  return { g, images, texts, get ops() { return ops; } };
}
const fakeCanvas = () => (w, h) => {
  const c = { width: w, height: h, _g: recCtx() };
  c.getContext = () => c._g.g;
  return c;
};

test('12.33.0 silhouette audit: every roster unit covered, hulls unique', () => {
  assert.equal(ROSTER.length, 96, '34 ships + 40 ground + 7 enemy + 9 flagships + 6 New World (12.35.0)');
  for (const id of ROSTER) {
    const a = ART.unitArt(id);
    assert.equal(a.id, id, `${id} resolves to itself, no fallback`);
    assert.ok(a.family && a.glyph && a.role && a.pip, id);
    assert.ok(a.hull.length >= 8, `${id} hull detail`);
  }
  const hulls = ROSTER.map(id => JSON.stringify(ART.unitArt(id).hull));
  assert.equal(new Set(hulls).size, ROSTER.length,
    'no two units share a silhouette outline');
  const families = new Set(ROSTER.map(id => ART.unitArt(id).family));
  assert.ok(families.size >= 18, `shape families: ${[...families]}`);
  // resolution paths the live state actually uses
  assert.equal(ART.unitArt({ design: 'dreadnought', owner: 'terran' }).id, 'dreadnought');
  assert.equal(ART.unitArt({ unitDesign: 'mechs', domain: 'ground', owner: 'terran' }).id, 'mechs');
  assert.equal(ART.unitArt({ cls: 'Vanguard', owner: 'terran' }).id, 'flagship_vanguard');
  assert.equal(ART.unitArt({ type: 'raider', owner: 'syndicate' }).id, 'raider');
  assert.equal(ART.unitArt({ type: 'leviathan', owner: 'leviathan' }).id, 'leviathan');
  assert.equal(ART.unitArt({ owner: 'unknown' }).id, 'unknown', 'unidentified contact');
});

test('12.33.0 role by shape alone: needle / ark / warship / capital / raider / monster', () => {
  const scout = ART.unitArt('scout'), settler = ART.unitArt('settler');
  const frigate = ART.unitArt('frigate'), dread = ART.unitArt('dreadnought');
  const raider = ART.unitArt('raider'), lev = ART.unitArt('leviathan');
  assert.equal(scout.family, 'needle'); assert.ok(scout.aspect > 3, 'scout slim needle');
  assert.equal(settler.family, 'ark'); assert.ok(settler.aspect < 1.4, 'settler bulky ark');
  assert.equal(settler.pip, 'round'); assert.equal(scout.pip, 'needle');
  assert.ok(dread.scale > frigate.scale * 1.5, 'dreadnought massive vs frigate');
  assert.equal(dread.pip, 'big'); assert.ok(dread.scale >= 1.5);
  assert.equal(ART.unitArt('carrier').family, 'slab', 'carrier flat deck');
  assert.equal(ART.unitArt('construction_vessel').family, 'boxy', 'constructor boxy frame');
  assert.equal(ART.unitArt('medevac_ship').family, 'cross', 'support cross');
  assert.equal(ART.unitArt('stealth_frigate').family, 'blade', 'stealth blade');
  assert.equal(raider.family, 'jagged'); assert.equal(raider.pip, 'jagged');
  assert.equal(lev.family, 'monster'); assert.equal(lev.pip, 'organic');
  assert.ok(lev.scale > dread.scale, 'monster biggest thing on screen');
  assert.equal(ART.unitArt('marines').family, 'chevron', 'infantry chevrons');
  assert.equal(ART.unitArt('mechs').family, 'mech', 'mech biped block');
  assert.equal(ART.unitArt('artillery').family, 'barrel', 'artillery long barrel');
  assert.equal(ART.unitArt('combat_drones').family, 'swarm', 'drone swarm');
  // every silhouette actually draws with hardware detail
  for (const id of ['scout', 'settler', 'frigate', 'dreadnought', 'carrier',
    'raider', 'corsair', 'drone', 'brood', 'leviathan', 'mechs', 'artillery',
    'marines', 'flagship_psion', 'flagship_medic', 'hero', 'patrol']) {
    const c = recCtx();
    ART.drawUnitSilhouette(c.g, ART.unitArt(id), 40, '#63eaff', { time: 1 });
    assert.ok(c.ops > 12, `${id} silhouette + detail draws (${c.ops} ops)`);
  }
});

test('12.33.0 faction grammar: owner reads before colour', () => {
  const choir = ART.unitArt({ design: 'frigate', owner: 'choir' });
  const synd = ART.unitArt({ design: 'frigate', owner: 'syndicate' });
  const helix = ART.unitArt({ design: 'frigate', owner: 'helix' });
  const terran = ART.unitArt({ design: 'frigate', owner: 'terran' });
  assert.deepEqual([choir.grammar, synd.grammar, helix.grammar, terran.grammar],
    ['organic', 'jagged', 'ring', 'naval']);
  assert.equal(ART.unitArt({ type: 'drone', owner: 'choir' }).grammar, 'organic');
  assert.equal(ART.unitArt({ type: 'corsair', owner: 'syndicate' }).grammar, 'jagged');
  assert.equal(ART.unitArt({ type: 'patrol', owner: 'helix' }).grammar, 'ring');
  const tv = read('public/tv.js'), play = read('public/play.js');
  assert.match(tv, /ART\.unitArt\(f\)/, 'TV resolves shared art');
  assert.match(play, /ART\.unitArt\(/, 'phone resolves shared art');
});

test('12.33.0 sprite atlas: bake once per class x colour, per-frame drawImage', () => {
  assert.deepEqual(ART.QUALITY.map(q => q.atlasCell), [96, 128, 160],
    'atlas cell by quality (lean projector smaller)');
  assert.deepEqual(ART.QUALITY.map(q => q.unitGlow), [0, 1, 1],
    'LOW bakes without glow; glow never per-frame');
  const atlas = ART.createUnitAtlas(fakeCanvas(), { cell: 128, glow: true });
  const art = ART.unitArt('dreadnought');
  const c = recCtx();
  for (let i = 0; i < 30; i++)
    ART.drawUnit(c.g, 0, 0, 20, art, '#00B7E8', { atlas, effPx: 20, deviceScale: 1 });
  assert.equal(atlas.stats.bakes, 1, 'one bake, then drawImage every frame');
  assert.equal(c.images.length, 30, 'per-frame cost is drawImage');
  // colour-blind palette colour = new key = rebake, identity unchanged
  ART.drawUnit(c.g, 0, 0, 20, art, ART.PCOL_CB[0], { atlas, effPx: 20, deviceScale: 1 });
  assert.equal(atlas.stats.bakes, 2, 'palette colour rebakes sprite');
  atlas.clear();
  ART.drawUnit(c.g, 0, 0, 20, art, '#00B7E8', { atlas, effPx: 20, deviceScale: 1 });
  assert.equal(atlas.stats.bakes, 3, 'clear on quality/palette change rebakes');
  // LRU cap bounds projector memory
  const small = ART.createUnitAtlas(fakeCanvas(), { cell: 64, cap: 8 });
  for (const id of ROSTER.slice(0, 30)) small.get(ART.unitArt(id), '#fff');
  assert.ok(small.size <= 8, 'atlas capped');
  const tv = read('public/tv.js'), play = read('public/play.js');
  assert.match(tv, /ART\.createUnitAtlas/, 'TV atlas');
  assert.match(tv, /unitAtlas\.clear\(\)/, 'TV atlas drops on quality/palette change');
  assert.match(play, /ART\.createUnitAtlas/, 'phone atlas parity');
  assert.doesNotMatch(tv, /drawPlayerShip|drawEnemy/, 'old samey hulls gone from TV');
});

test('12.33.0 banner system: pennant shape, glyph, HP edge, status, flagship', () => {
  const flag = { owner: 'terran', design: 'commander_ship', commander: {},
    hp: 40, maxHp: 100, shield: 10, maxShield: 20, fort: 3, cargoCount: 2 };
  const b = ART.unitBanner(flag, ART.unitArt(flag), { ready: true });
  assert.equal(b.flagship, true); assert.equal(b.shape, 'flagship');
  assert.equal(b.priority, 8, 'flagship banner priority');
  assert.equal(b.hpPct, .4); assert.equal(b.shieldPct, .5);
  assert.deepEqual(b.status.map(s => s.id), ['fortified', 'ready', 'cargo']);
  const hostile = ART.unitBanner({ owner: 'syndicate', type: 'corsair', hp: 9, maxHp: 10 },
    ART.unitArt({ type: 'corsair', owner: 'syndicate' }));
  assert.equal(hostile.shape, 'jagged', 'hostile pennant shape-coded');
  assert.equal(hostile.threat, true);
  const player = ART.unitBanner({ owner: 'terran', design: 'frigate', hp: 9, maxHp: 10 },
    ART.unitArt('frigate'));
  assert.equal(player.shape, 'swallowtail');
  const lev = ART.unitBanner({ owner: 'leviathan', type: 'leviathan', hp: 5, maxHp: 10 },
    ART.unitArt('leviathan'));
  assert.equal(lev.priority, 10, 'leviathan top priority');
  const settler = ART.unitBanner({ owner: 'terran', unitDesign: 'settler', hp: 5, maxHp: 10 },
    ART.unitArt({ unitDesign: 'settler', owner: 'terran' }));
  assert.equal(settler.priority, 6, 'precious civilian banner stands out');
  // banner draws; universe LOD keeps only flagship/threat banners
  const c = recCtx();
  assert.equal(ART.drawUnitBanner(c.g, 0, 0, 12, b, '#00B7E8',
    { effPx: 20, deviceScale: 1 }), true);
  assert.ok(c.texts.includes('★'), 'flagship star drawn');
  assert.equal(ART.drawUnitBanner(c.g, 0, 0, 6, player, '#00B7E8',
    { effPx: 5, deviceScale: 1 }), false, 'ordinary banner culled at universe LOD');
  assert.equal(ART.drawUnitBanner(c.g, 0, 0, 6, hostile, '#ff9a3d',
    { effPx: 5, deviceScale: 1 }), true, 'threat banner survives universe LOD');
  const tv = read('public/tv.js'), play = read('public/play.js');
  assert.match(tv, /ART\.drawUnitBanner\(ctx/, 'TV banner in drawFleet');
  assert.match(play, /ART\.drawUnitBanner\(g/, 'phone banner parity');
  assert.match(tv, /pri: Math\.max\(banner\.priority/, 'banner priority in label manager');
});

test('12.33.0 minimum couch size + LOD pips keep identity', () => {
  // galaxy zoom on projector: hex ~5.5 device px, cam.z ~0.18 world->device
  const scout = ART.unitLod(ART.unitArt('scout'), 3, 5.5, .18);
  assert.equal(scout.mode, 'pip', 'below 8px hexes = pip');
  const dreadPip = ART.unitLod(ART.unitArt('dreadnought'), 3, 5.5, .18);
  const settlerPip = ART.unitLod(ART.unitArt('settler'), 3, 5.5, .18);
  assert.ok(dreadPip.devicePx > scout.devicePx, 'dreadnought pip bigger than scout pip');
  assert.equal(settlerPip.pip, 'round'); assert.equal(scout.pip, 'needle');
  // galaxy/action zoom: model never below ~14 device px across
  for (const id of ['scout', 'frigate', 'settler', 'dreadnought']) {
    const lod = ART.unitLod(ART.unitArt(id), 3, 9, .3);
    assert.equal(lod.mode, 'model', id);
    assert.ok(lod.devicePx >= 14, `${id} min couch size ${lod.devicePx.toFixed(1)}px`);
  }
  const big = ART.unitLod(ART.unitArt('dreadnought'), 30, 30, 1);
  const small = ART.unitLod(ART.unitArt('scout'), 30, 30, 1);
  assert.ok(big.r > small.r * 1.8, 'class size scaling at action zoom');
  // pips draw shape-coded
  for (const id of ['scout', 'settler', 'dreadnought', 'raider', 'leviathan', 'marines']) {
    const c = recCtx();
    const lod = ART.drawUnit(c.g, 0, 0, 3, ART.unitArt(id), '#fff',
      { effPx: 5, deviceScale: .2 });
    assert.equal(lod.mode, 'pip', id); assert.ok(c.ops > 3, `${id} pip draws`);
  }
});

test('12.33.0 colour-blind palette support: shape + glyph, not colour alone', () => {
  assert.equal(ART.PCOL_CB.length, 6, 'Okabe-Ito set present');
  // same unit in standard vs colour-blind colour: identical silhouette/pip/banner shape
  for (const id of ['scout', 'settler', 'dreadnought', 'raider']) {
    const a = ART.unitArt(id);
    const bStd = ART.unitBanner({ owner: 'terran', hp: 5, maxHp: 10 }, a);
    assert.equal(bStd.shape, a.flagship ? 'flagship' : 'swallowtail', id);
    assert.ok(a.glyph && a.pip, `${id} glyph+pip carry identity`);
  }
  const tv = read('public/tv.js'), play = read('public/play.js');
  assert.match(tv, /pref\.pal === 'cb' \? PCOL_CB/, 'TV colour-blind palette');
  assert.match(play, /sfPal === 'cb' \? PCOL_CB/, 'phone colour-blind palette');
  assert.match(tv, /qLevel \+ '\|' \+ pref\.pal/, 'TV atlas key includes palette');
  assert.match(play, /sfPal \+ '\|'/, 'phone atlas key includes palette');
});

test('12.33.0 phone parity: drawShipModel is shared art, no parallel hulls', () => {
  const play = read('public/play.js'), tv = read('public/tv.js');
  assert.match(play, /function drawShipModel/, 'drawShipModel kept as entry point');
  assert.match(play, /ART\.drawUnit\(g, x, y/, 'phone model = shared drawUnit');
  assert.match(tv, /ART\.drawUnit\(ctx, x, y/, 'TV model = shared drawUnit');
  assert.doesNotMatch(play, /flagship_vanguard:\[\[/, 'parallel phone hull table gone');
  assert.match(play, /shared silhouette \(leviathan included\)/, 'leviathan parity');
});

test('12.33.0 TV renders 100-fleet stress state (harness)', () => {
  const g = E.createGame(12345, [{ name: 'Karl', class: 'Vanguard' }], {});
  G.applyToGame(g, G.generate({ seed: 12345 }));
  const state = E.publicState(g);
  const systems = Object.entries(state.tiles).filter(([, t]) => t.t === 'system');
  assert.ok(systems.length >= 20, 'seeded systems for stress fleets');
  const designs = ROSTER.filter(id => !id.startsWith('flagship_'));
  state.fleets = Array.from({ length: 100 }, (_, i) => {
    const [q, r] = systems[i % systems.length][0].split(',').map(Number);
    const id = designs[i % designs.length];
    const enemy = ['drone', 'spitter', 'brood', 'raider', 'corsair', 'patrol', 'leviathan'].includes(id);
    const ground = !!E.GROUND_UNITS[id];
    return { id: 'stress' + i, name: 'Unit ' + i, q, r,
      owner: enemy ? (id === 'leviathan' ? 'leviathan' : id === 'patrol' ? 'helix'
        : ['raider', 'corsair'].includes(id) ? 'syndicate' : 'choir') : 'terran',
      playerId: state.players[0].id, type: enemy ? id : id,
      design: enemy || ground ? null : id, unitDesign: ground ? id : null,
      domain: ground ? 'ground' : 'space', cls: 'Unit',
      hp: 30 + (i % 60), maxHp: 100, shield: i % 20, maxShield: 20,
      fort: i % 4, cloak: 0, stun: 0, commander: i === 0 ? { level: 1 } : null };
  });
  state.vis = Object.keys(state.tiles);
  const t0 = Date.now();
  const auto = createTvHarness(state, {});
  auto.sendState(state); auto.frames(30);
  const ms = Date.now() - t0;
  assert.ok(auto.log.ops > 1000, '100 fleets drawn');
  assert.ok(auto.log.images.length > 100, 'atlas sprites blitted per frame');
  assert.ok(ms < 8000, `100-fleet bake+30 frames headless ${ms}ms (recording ctx, not device fps)`);
  const glyphs = auto.log.texts.map(t => t.text);
  assert.ok(glyphs.some(t => ['➤', '⌂', '⚔', '☠', '✹'].includes(t)),
    'banner role glyphs rendered');
  const low = createTvHarness(state, { storage: { sfTvGfx: 'low' } });
  low.sendState(state); low.frames(20);
  assert.ok(low.log.ops > 500, 'LOW lean projector still renders units+banners');
  const reduced = createTvHarness(state, { reducedMotion: true });
  reduced.sendState(state); reduced.frames(20);
  assert.ok(reduced.log.ops > 500, 'reduced-motion units render');
  const cb = createTvHarness(state, { storage: { sfTvPal: 'cb' } });
  cb.sendState(state); cb.frames(15);
  assert.ok(cb.log.ops > 500, 'colour-blind palette renders');
  const universe = createTvHarness(state, { storage: { sfTvView: 'universe' } });
  universe.sendState(state); universe.frames(15);
  assert.ok(universe.log.texts.map(t => t.text).includes('THE REACH'), 'universe intact');
  assert.equal(DP.defaultsFor('lean').mode, 'flat', 'DETAIL lean intact');
  assert.equal(DP.defaultsFor('high').mode, 'diorama', 'DETAIL Shield intact');
  assert.match(read('public/tv.js'), /no new fullscreen DOM layer \(layers ≤ 3\)/);
});

test('12.33.0 versions track across server and apps', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.35.0');
  for (const mod of ['android', 'androidtv']) {
    const gradle = read(`${mod}/app/build.gradle`);
    assert.match(gradle, /versionCode 12350/, mod);
    assert.match(gradle, /versionName '12\.35\.0'/, mod);
  }
});
