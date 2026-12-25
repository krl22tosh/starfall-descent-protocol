'use strict';
/* 12.36.0 — Civ VII Phases 4-7 relanded onto main + Christmas playtest
 * fix batch (Karl, 2026-12-25: "do everything right now").
 * Phases 4-7 (PRs #41-#44) had merged into stacked branches, never main;
 * main stayed 12.31.1, which is also why buildings looked plain/samey
 * on Karl's server: no city sprawl, no district silhouettes. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine');
const Turn = require('../turn');
const Advisor = require('../advisor');
const Galaxy = require('../galaxy');
const ART = require('../public/art');
const DP = require('../public/device-profile');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

function foundedGame(seed) {
  const g = E.createGame(seed, []);
  const p = E.addPlayer(g, 'Test Captain', 'Vanguard', {});
  const settler = g.fleets.find(f => f.playerId === p.id && f.unitDesign === 'settler');
  const site = Object.values(g.tiles).find(t => t.t === 'system' &&
    !g.colonies.some(c => c.q === t.q && c.r === t.r) &&
    !g.strongholds.some(s => s.q === t.q && s.r === t.r) &&
    !(t.own && t.own !== 'terran' && t.own !== `player:${p.id}`));
  settler.q = site.q; settler.r = site.r; settler.ap = 1;
  E.act(g, p, 'colonize', { unitId: settler.id });
  Galaxy.ensure(g);
  g.galaxy.victories = ['ascension', 'economic', 'military', 'diplomatic'];
  g.galaxy.sandbox = false;
  return { g, p, capital: g.colonies.find(c => c.ownerPid === p.id && c.capital) };
}

test('12.36.0 reland: Phases 4-7 content present on this branch', () => {
  for (const f of ['CHANGELOG-12.32.0.md', 'CHANGELOG-12.33.0.md',
    'CHANGELOG-12.34.0.md', 'CHANGELOG-12.35.0.md', 'new-world.js',
    'test/12-32-0-civ7-phase4-cities.test.js',
    'test/12-33-0-civ7-phase5-silhouettes.test.js',
    'test/12-34-0-civ7-phase6-hud-minimap.test.js',
    'test/12-35-0-civ7-phase7-new-world.test.js'])
    assert.ok(fs.existsSync(path.join(root, f)), f);
  assert.equal(typeof ART.sprawlCells, 'function', 'Phase 4 sprawl');
  assert.equal(typeof ART.drawDistrict, 'function', 'Phase 4 districts');
  assert.match(read('public/tv.js'), /drawMinimapTv/, 'Phase 6 minimap');
  assert.match(read('public/browsertv.html'), /id="minimap"/, 'Phase 6 minimap DOM');
  // 12.31.1 fixes must not regress in the reland merge.
  assert.match(read('engine.js'), /fleetId: f \? f\.id : null/, 'captain-down publicState');
  assert.match(read('engine.js'), /No surviving fleet to respawn/, 'captain-down respawn');
  assert.match(read('public/tv.js'), /12\.31\.1: comment must not share the line/, 'TV label transform');
});

test('12.36.0 buildings: first-city shipyard/defense get real district hexes', () => {
  const { g, capital } = foundedGame(123601);
  assert.deepEqual([...capital.buildings].sort(), ['defense', 'shipyard']);
  const siteIds = (capital.buildingSites || []).map(x => x.id).sort();
  assert.deepEqual(siteIds, ['defense', 'shipyard'],
    'starting buildings render as gantry + turret silhouettes, not filler');
  for (const s of capital.buildingSites) {
    assert.ok(!(s.q === capital.q && s.r === capital.r), 'district beside core');
    assert.equal(g.tiles[`${s.q},${s.r}`].cityBuilding.buildingId, s.id);
  }
  const state = E.publicState(g);
  const pub = state.colonies.find(c => c.id === capital.id);
  assert.equal(pub.buildingSites.length, 2, 'sites reach TV/phone state');
});

test('12.36.0 buildings: silhouette families differ by shape, not just colour', () => {
  const fams = {};
  for (const id of Object.keys(E.BUILD)) {
    const d = ART.districtArt(id);
    fams[d.kind] = d;
    assert.ok(d.height > 0 && d.width > 0, id);
  }
  assert.ok(Object.keys(fams).length >= 8, `families: ${Object.keys(fams)}`);
  // Outline alone: needle spire vs squat wide dome vs broad gantry.
  assert.ok(fams.spire.height > fams.dome.height * 2, 'spire towers over dome');
  assert.ok(fams.dome.width > fams.spire.width * 1.7, 'dome footprint far wider');
  assert.ok(fams.gantry.width > fams.civic.width, 'gantry broader than civic towers');
  assert.ok(fams.turret.height < fams.civic.height, 'turret bunker lower than civic');
  const tv = read('public/art.js');
  assert.match(tv, /g\.scale\(d\.width \|\| 1, 1\)/, 'footprint applied in draw');
});

test('12.36.0 TV cosmos fetch is lazy + throttled, never per state emit', () => {
  const tv = read('public/tv.js');
  assert.equal((tv.match(/\/api\/universe/g) || []).length, 1, 'one universe fetch site');
  assert.match(tv, /cosmosTvBusy\|\|Date\.now\(\)-cosmosTvAt<5000/, 'throttle live code');
  const onState = tv.slice(tv.indexOf('function onState'), tv.indexOf('const TV_VIEWS'));
  assert.ok(!onState.includes('/api/universe'), 'onState does not fetch universe');
  assert.ok(!onState.includes('updateCosmosTV()'), 'onState does not trigger cosmos');
});

test('12.36.0 TV stale poll cannot rewind state (epoch + stateSeq guard)', () => {
  const g = E.createGame(123602, [{ name: 'Karl', class: 'Vanguard' }]);
  const a = E.publicState(g), b = E.publicState(g);
  assert.ok(b.stateSeq > a.stateSeq, 'stateSeq monotonic per emit');
  assert.equal(a.epoch, b.epoch);
  const g2 = E.createGame(123603, [{ name: 'Karl', class: 'Vanguard' }]);
  assert.notEqual(E.publicState(g2).epoch, a.epoch, 'new game = new epoch');
  const tv = read('public/tv.js');
  assert.match(tv, /ns\.stateSeq < S\.stateSeq\) return;/, 'stale state dropped');
  assert.match(tv, /ns\.epoch \|\| 0\) !== \(S\.epoch \|\| 0\)\) lastFx = 0;/, 'epoch reset');
});

test('12.36.0 desktop NVIDIA browser is not a Shield; native Shield still is', () => {
  const desktop = DP.classify({ native: false,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140',
    glRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)' });
  assert.equal(desktop.tier, 'browser');
  assert.equal(DP.defaultsFor(desktop.tier).mode, 'flat');
  const shield = DP.classify({ native: true, model: 'SHIELD Android TV',
    manufacturer: 'NVIDIA', hardware: 'foster' });
  assert.equal(shield.tier, 'high');
  assert.equal(DP.defaultsFor(shield.tier).mode, 'diorama');
  const projector = DP.classify({ native: true, model: 'HY300 Pro', totalMemMb: 1024, hardwareConcurrency: 4 });
  assert.equal(projector.tier, 'lean');
});

test('12.36.0 first-colony price: engine, advisor and phone agree (120/25/5)', () => {
  const g = E.createGame(123604, []);
  const p = E.addPlayer(g, 'Test Captain', 'Vanguard', {});
  assert.deepEqual(
    (({ credits, alloys, food }) => ({ credits, alloys, food }))(E.firstColonyCost(g, p)),
    { credits: 120, alloys: 25, food: 5 }, 'engine first price');
  const card = Advisor.recommend(g, p).find(c => c.id === 'found-home');
  assert.ok(card && /120 credits, 25 alloys and 5 food/.test(card.body), 'advisor quotes engine price');
  const play = read('public/play.js');
  assert.match(play, /colonizeCost = \(\) =>[\s\S]{0,220}\{ credits: 120, alloys: 25, food: 5 \}/,
    'phone gate uses first price before first city');
  assert.ok(!/canPay\(\{ credits: 200, alloys: 40, food: 10 \}/.test(play),
    'no hard-coded later price at the gate');
  const { g: g2, p: p2 } = foundedGame(123605);
  assert.deepEqual(
    (({ credits, alloys, food }) => ({ credits, alloys, food }))(E.firstColonyCost(g2, p2)),
    { credits: 200, alloys: 40, food: 10 }, 'later colonies keep full price');
});

test('12.36.0 browsertv quality chip/panel visible; G/P/T/M flash it', () => {
  const html = read('public/browsertv.html');
  assert.match(html, /id="dispBtn"/); assert.match(html, /id="dispPanel"/);
  assert.match(html, /id="dispState"/);
  const tv = read('public/tv.js');
  for (const fn of ['cycleGfx', 'cyclePal', 'cycleText', 'cycleView'])
    assert.match(tv, new RegExp(`function ${fn}\\(\\) \\{[^}]*flashDispPanel\\(\\)`), fn);
  assert.match(tv, /function flashDispPanel\(\) \{[\s\S]{0,200}classList\.add\('open'\)/);
});

test('12.36.0 TV cities deck scopes to Concord captains, honestly labelled', () => {
  const tv = read('public/tv.js');
  assert.match(tv, /cities=\(S\.colonies\|\|\[\]\)\.filter\(c=>c\.ownerPid\)/);
  assert.match(tv, /row\('CONCORD CITIES',cities\.length\)/);
  assert.ok(!tv.includes("'YOUR CITIES'"), 'no YOUR CITIES over all colonies');
});

test('12.36.0 ENGAGE on non-war flagship auto-clears with notice', () => {
  const { g, p } = foundedGame(123606);
  const ship = g.fleets.find(f => f.playerId === p.id && f.hp > 0 && (f.atk || 0) > 0);
  const foe = g.fleets.find(f => f.owner === 'helix' && f.hp > 0);
  assert.ok(ship && foe, 'preconditions');
  assert.equal(E.isHostile(g, 'helix'), false, 'helix not at war');
  ship.q = foe.q; ship.r = foe.r; ship.ap = 1; ship.mp = 2;
  ship.orders = { mode: 'engage', targetId: foe.id, target: { q: foe.q, r: foe.r }, engage: true };
  Turn.executePlayerOrders(g);
  assert.equal(ship.orders.mode, 'none', 'order cleared, not pinned');
  assert.ok(g.log.some(l => /ENGAGE cleared/.test(l.text) && /not at war/.test(l.text)),
    'captain told why');
  // Second cycle: no retry loop, no repeated log spam.
  const before = g.log.filter(l => /ENGAGE cleared/.test(l.text)).length;
  Turn.executePlayerOrders(g);
  assert.equal(g.log.filter(l => /ENGAGE cleared/.test(l.text)).length, before);
});

test('12.36.0 Economic Dominance does not fire turn 60 with Leviathan alive', () => {
  const { g, p } = foundedGame(123607);
  p.civ.resources = { credits: 9000, alloys: 3000, crystals: 2000, food: 500, influence: 100 };
  p.techs = Object.keys(E.TECHS);
  const proto = g.fleets.find(f => f.playerId === p.id && (f.atk || 0) > 0);
  for (let i = 0; i < 60; i++) g.fleets.push({ ...proto, id: 'econ' + i, unitDesign: 'gunboat', hp: 50 });
  assert.ok(E.civilizationScore(g, p.id) >= 1500, 'above economic threshold');
  g.turn = 60; g.doom.turn = 45; g.doom.spawned = true; g.doom.defeated = false;
  Turn.checkEnd(g);
  assert.equal(g.phase, 'play', 'turn-60 economic victory gated by living Leviathan');
  g.doom.defeated = true;
  Turn.checkEnd(g);
  assert.equal(g.phase, 'victory');
  assert.equal(g.victory.title, 'ECONOMIC DOMINANCE');
});

test('12.36.0 stale labels: END TURN, no version badges, headline needs colonies', () => {
  const play = read('public/play.js');
  assert.ok(!play.includes('Tap READY'), 'advisor deck says END TURN');
  assert.ok(!play.includes('12.7 · THE CONVERGENCE'));
  assert.ok(!read('public/play.html').includes('3.3 SPECIALIZATIONS'));
  const turn = read('turn.js');
  assert.match(turn, /headlinePool[\s\S]{0,160}COLONIES[\s\S]{0,120}ownerPid/,
    'CIRCLES YOUR COLONIES only when colonies exist');
});

test('12.36.0 versions track across server and apps', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.36.0');
  for (const mod of ['android', 'androidtv']) {
    const gradle = read(`${mod}/app/build.gradle`);
    assert.match(gradle, /versionCode 12360/, mod);
    assert.match(gradle, /versionName '12\.36\.0'/, mod);
  }
});
