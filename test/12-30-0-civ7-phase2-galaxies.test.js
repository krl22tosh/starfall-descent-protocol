'use strict';
/* 12.30.0 — Civ VII Phase 2: galaxies as continents.
 * Universe = world map, galaxies = landmasses, deep void = ocean.
 * Generation, fog-safe silhouette payload, old-save back-compat,
 * universe-altitude LOD on the TV. Karl merges + couch-tests before Phase 3. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const E = require('../engine');
const G = require('../galaxy');
const L = require('../galaxy-layout');
const SF = require('../public/shared');
const { createTvHarness } = require('./helpers/tv-harness');

function newGame(seed = 12345, opts = {}) {
  const g = E.createGame(seed, [{ name: 'Karl', class: 'Vanguard' }], opts);
  G.applyToGame(g, G.generate({ seed, multiGalaxy: opts.multiGalaxy }));
  return g;
}

test('12.30.0 layout: 3 distinct continents separated by deep void', () => {
  for (const seed of [1, 42, 999, 12345, 20261224]) {
    const lay = L.layout(seed, {});
    assert.equal(lay.galaxies.length, 3);
    assert.equal(new Set(lay.galaxies.map(g => g.shape)).size, 3, 'no repeated shape');
    assert.equal(new Set(lay.galaxies.map(g => g.hue)).size, 3, 'distinct hues');
    assert.equal(new Set(lay.galaxies.map(g => g.character.id)).size, 3, 'distinct terrain character');
    const [home, d1, d2] = lay.galaxies;
    assert.ok(home.tileCount > d1.tileCount && home.tileCount > d2.tileCount, 'home is the big continent');
    assert.ok(home.bounds.maxCol - home.bounds.minCol >= 55, 'home fills the resting frame');
    /* Narrowest deep-void lane between home and either distant galaxy. */
    let lane = Infinity;
    for (let r = 0; r < SF.H; r++) {
      let lastHome = -1, firstDist = Infinity;
      for (let c = 0; c < SF.W; c++) {
        const t = L.tileAtCol(c, r), a = lay.assign.get(SF.key(t.q, t.r));
        if (a.gal === 0) lastHome = c;
        if (a.gal > 0 && firstDist === Infinity) firstDist = c;
      }
      if (lastHome >= 0 && firstDist < Infinity) lane = Math.min(lane, firstDist - lastHome - 1);
    }
    assert.ok(lane >= 8, `void lane ${lane} hexes on seed ${seed}`);
    for (const gal of lay.galaxies) {
      assert.equal(gal.mask.length, 24);
      assert.ok(gal.mask.every(row => row.length === 40));
      assert.ok(gal.mask.join('').includes('#'), 'silhouette mask has land');
    }
  }
  assert.deepEqual(L.layout(7, {}).galaxies.map(g => g.name), L.layout(7, {}).galaxies.map(g => g.name), 'deterministic');
});

test('12.30.0 generation: terrain/systems/starts respect continents', () => {
  const g = newGame();
  const tiles = Object.values(g.tiles);
  assert.equal(tiles.length, 120 * 72, 'grid does not grow');
  assert.ok(tiles.every(t => t.gal != null), 'every tile has gal id');
  assert.ok(tiles.filter(t => t.deepVoid && t.shoal == null).every(t => t.t === 'void'), 'deep void is ocean');
  assert.ok(tiles.some(t => t.shoal != null), 'rim shoals exist');
  assert.ok(tiles.some(t => t.rim && t.gal >= 0), 'rim hexes marked');
  const systems = [0, 1, 2].map(id => tiles.filter(t => t.t === 'system' && t.gal === id).length);
  assert.ok(systems[0] > 250, `home systems ${systems[0]}`);
  assert.ok(systems[1] > 25 && systems[2] > 25, `distant seeded ${systems}`);
  assert.equal(tiles.filter(t => t.t === 'system' && t.gal < 0).length, 0, 'no systems in the void');
  /* 12.35.0 Phase 7: home powers start home; New World powers start
     dormant on their own continent. */
  for (const f of g.fleets) {
    if (f.newWorld) assert.equal(g.tiles[SF.key(f.q, f.r)].gal, f.gal, `${f.owner} starts on its continent`);
    else assert.equal(g.tiles[SF.key(f.q, f.r)].gal, 0, `${f.owner} starts home`);
  }
  assert.equal(g.tiles[SF.key(g.beaconPos.q, g.beaconPos.r)].gal, 0, 'beacon home');
  assert.ok(g.mysteries.every(m => g.tiles[SF.key(m.q, m.r)].gal === 0), 'mysteries home');
  const dormant = g.strongholds.filter(s => s.dormant);
  assert.equal(dormant.length, 2, 'one dormant stronghold per distant galaxy');
  assert.ok(dormant.every(s => s.gal > 0 && s.atk === 0));
  E.computeTerritory(g);
  assert.ok(tiles.filter(t => t.deepVoid).every(t => !t.own), 'void never owned');
  assert.ok(!tiles.some(t => t.own === 'dormant'), 'dormant claims no territory');
});

test('12.30.0 map option off + old saves stay single-galaxy', () => {
  const single = newGame(999, { multiGalaxy: false });
  assert.equal(single.universeMap.multi, false);
  assert.equal(single.universeMap.galaxies.length, 1);
  assert.ok(Object.values(single.tiles).every(t => t.gal === 0 && !t.deepVoid));
  assert.equal(G.config({}).multiGalaxy, true, 'default ON for new campaigns');
  assert.equal(G.config({ multiGalaxy: false }).galaxyCount, 1);

  /* Pre-12.30 save shape: no universeMap, no gal on tiles. */
  const old = E.createGame(4242, [{ name: 'Karl', class: 'Scout' }], { multiGalaxy: false });
  delete old.universeMap;
  for (const t of Object.values(old.tiles)) { delete t.gal; delete t.deepVoid; }
  const before = Object.values(old.tiles).filter(t => t.t === 'system').length;
  E.upgrade(old);
  assert.equal(old.universeMap.multi, false, 'old save loads single-galaxy');
  assert.equal(old.universeMap.galaxies.length, 1);
  assert.ok(Object.values(old.tiles).every(t => t.gal === 0));
  assert.equal(Object.values(old.tiles).filter(t => t.t === 'system').length, before, 'world not re-carved');
  const state = E.publicState(old);
  assert.equal(state.universeMap.galaxies.length, 1);
});

test('12.30.0 fog: distant galaxies ship smudge only until discovered', () => {
  const g = newGame();
  let state = E.publicState(g);
  const distant = state.universeMap.galaxies.filter(x => x.role === 'distant');
  assert.equal(distant.length, 2);
  for (const gal of distant) {
    assert.equal(gal.discovered, false);
    assert.equal(gal.label, 'UNRESOLVED GALACTIC SIGNAL');
    assert.ok(!gal.mask && !gal.name && !gal.bounds && !gal.shape, 'no silhouette/name leak');
    assert.ok(gal.centre && gal.radius > 0 && gal.hue != null, 'smudge placement only');
  }
  assert.ok(state.universeMap.galaxies[0].mask, 'home silhouette public');
  assert.ok(!Object.keys(state.tiles).some(k => g.tiles[k].gal > 0), 'no distant tiles explored yet');
  assert.ok(!state.strongholds.some(s => s.dormant), 'dormant strongholds hidden');

  /* Explore one distant hex: name + silhouette unlock, still no tile detail
   * beyond the explored hex itself. */
  const site = Object.values(g.tiles).find(t => t.gal === 1 && t.t === 'system');
  E.explore(g, site.q, site.r, 1);
  state = E.publicState(g);
  const found = state.universeMap.galaxies.find(x => x.id === 1);
  assert.equal(found.discovered, true);
  assert.ok(found.name && found.mask, 'discovered galaxy named with silhouette');
  assert.equal(state.universeMap.galaxies.find(x => x.id === 2).discovered, false);
  const leaked = Object.keys(state.tiles).filter(k => g.tiles[k].gal === 1);
  assert.ok(leaked.length <= 7, `only explored hexes ship (${leaked.length})`);
});

test('12.30.0 LOD altitudes + TV universe view is silhouette-cheap', () => {
  assert.equal(SF.lodFor(5), 'universe');
  assert.equal(SF.lodFor(8), 'galaxy');
  assert.equal(SF.lodFor(18), 'galaxy');
  assert.equal(SF.lodFor(30), 'action');
  assert.equal(L.lodFor(5), SF.lodFor(5));

  const state = E.publicState(newGame());
  const auto = createTvHarness(state, {});
  auto.sendState(state); auto.frames(20);
  const universe = createTvHarness(state, { storage: { sfTvView: 'universe' } });
  universe.sendState(state); universe.frames(20);
  const texts = universe.log.texts.map(t => t.text);
  assert.ok(texts.includes('THE REACH'), 'home galaxy labelled');
  assert.ok(texts.filter(t => t === 'UNRESOLVED GALACTIC SIGNAL').length >= 2, 'distant smudges labelled');
  assert.ok(universe.log.ops < auto.log.ops / 4,
    `universe ops ${universe.log.ops} << galaxy ops ${auto.log.ops}`);
  const tv = read('public/tv.js');
  assert.match(tv, /homeGalaxyFrame/, 'resting view frames home continent');
  assert.match(tv, /drawUniverseLayer/, 'universe silhouette layer');
  assert.match(read('public/play.js'), /UNRESOLVED SIGNAL/, 'phone universe chip');
});

test('12.30.0 payload + generation stay inside §4 budgets', () => {
  const t0 = Date.now();
  const g = newGame();
  const genMs = Date.now() - t0;
  assert.ok(genMs < 3000, `generation ${genMs}ms on this VM`);
  const state = E.publicState(g);
  const bytes = Buffer.byteLength(JSON.stringify(state));
  assert.ok(bytes < 160000, `public payload ${bytes} bytes`);
  const metaBytes = Buffer.byteLength(JSON.stringify(state.universeMap));
  assert.ok(metaBytes < 4000, `universe metadata ${metaBytes} bytes (masks, not tiles)`);
});

test('12.30.0 versions track across server and apps', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.36.0');
  for (const mod of ['android', 'androidtv']) {
    const gradle = read(`${mod}/app/build.gradle`);
    assert.match(gradle, /versionCode 12360/, mod);
    assert.match(gradle, /versionName '12\.36\.0'/, mod);
  }
});
