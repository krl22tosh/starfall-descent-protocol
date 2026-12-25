'use strict';
/* 12.35.0 — Civ VII Phase 7: The New World (plan §7/§10).
 * Void Navigation gate (shoals enterable, deep void closed pre-tech,
 * survey/colony/support cross at 2, warships at 3, ground never),
 * crossing expedition (telegraphed departure, arc in public state,
 * supply attrition that cripples but never kills, mid-void event,
 * landfall), Verdant Reach (Mycelial seeding + ecological memory,
 * Spore Corsair infection/drift/purge counterplay, Mother of Gardens
 * terraforming/shepherding), Ashen Crown (Forge auction/bounty/credit,
 * Claimjumper infrastructure theft + patrol counterplay, Kiln eating
 * belts/leaving slag/lure/radiation death), dormant-until-contact AI
 * and fog-safe payload, first-contact banner/narration/chronicle/codex,
 * advisor landfall directives, new silhouettes via Phase 5 system,
 * TV/phone arcs, old single-galaxy saves unaffected. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const E = require('../engine');
const NW = require('../new-world');
const ART = require('../public/art');
const SF = require('../public/shared');
const Advisor = require('../advisor');
const Chronicle = require('../chronicle');

function newGame(seed = 1235001, opts = {}) {
  return E.createGame(seed, [{ name: 'Karl', class: 'Vanguard' }], opts);
}
const H = () => E.NW_HELPERS();
function grantVoidNav(g) {
  const p = g.players[0];
  p.techs = [...new Set([...(p.techs || []), 'void_navigation'])];
  return p;
}
/* A rim hex of galaxy galId nearest the home galaxy, plus a deep-void
 * hex beside it — the staging geometry of a crossing. */
function rimAndVoid(g, galId) {
  const voids = Object.values(g.tiles).filter(t => t.deepVoid && t.shoal == null);
  let best = null;
  for (const t of Object.values(g.tiles)) {
    if (t.gal !== galId || t.t === 'hole') continue;
    const v = voids.find(x => SF.dist(x, t) === 1);
    if (v && (!best || t.q < best.rim.q)) best = { rim: t, void: v };
  }
  return best;
}
function teleport(g, fleet, at) {
  fleet.q = at.q; fleet.r = at.r;
  g.fleets.filter(x => x.embarkedOn === fleet.id).forEach(x => { x.q = at.q; x.r = at.r; });
  E.explore(g, at.q, at.r, fleet.vision || 2, fleet.playerId);
}

test('12.35.0 canonical continents: Verdant Reach + Ashen Crown, dormant + fogged', () => {
  const g = newGame();
  const [, verdant, ashen] = g.universeMap.galaxies;
  assert.equal(verdant.name, 'The Verdant Reach');
  assert.equal(verdant.character, 'nebula-drowned');
  assert.equal(ashen.name, 'The Ashen Crown');
  assert.equal(ashen.character, 'asteroid-riddled');
  const nwFleets = g.fleets.filter(f => f.newWorld);
  assert.equal(nwFleets.length, 10, 'both continents seeded');
  assert.ok(nwFleets.every(f => f.dormant), 'dormant until contact');
  assert.deepEqual([...new Set(nwFleets.map(f => f.owner))].sort(),
    ['claimjumpers', 'forge', 'mycelial', 'spore']);
  const S = E.publicState(g);
  assert.ok(!S.factions.some(f => NW.NEW_FACTIONS.includes(f.id)),
    'New World powers hidden from public state until met');
  assert.deepEqual(S.newWorld.galaxies.map(x => x.contacted), [false, false]);
  assert.equal(S.newWorld.codex.length, 0, 'no codex spoilers');
  assert.ok(!JSON.stringify(S.newWorld).includes('Mycelial'), 'no faction spoiler in payload');
  /* Dormant simulation: ticking changes nothing over there. */
  const before = nwFleets.map(f => `${f.q},${f.r},${f.hp}`).join('|');
  for (let i = 0; i < 6; i++) { g.turn++; NW.tick(g, H()); }
  assert.equal(nwFleets.map(f => `${f.q},${f.r},${f.hp}`).join('|'), before,
    'dormant AI does not move/grow (perf + surprise)');
});

test('12.35.0 Void Navigation gate: shoals yes, deep void no, class costs', () => {
  const g = newGame();
  const p = g.players[0];
  const flagship = g.fleets.find(f => f.id === p.fleetId);
  const { rim, void: deep } = rimAndVoid(g, 1);
  const shoal = Object.values(g.tiles).find(t => t.deepVoid && t.shoal != null);
  assert.ok(shoal, 'rim shoals exist');
  let cf = E.costFn(g, flagship);
  assert.equal(cf(shoal.q, shoal.r), 2, 'shoals enterable pre-tech (coastal hugging)');
  assert.equal(cf(deep.q, deep.r), Infinity, 'deep void closed before Void Navigation');
  assert.equal(cf(rim.q, rim.r), Infinity, 'distant galaxy unreachable pre-tech (void wall)');
  grantVoidNav(g);
  cf = E.costFn(g, flagship);
  assert.equal(cf(deep.q, deep.r), 2, 'captain ship crosses at 2/hex');
  const settler = g.fleets.find(f => f.owner === 'terran' && f.unitDesign === 'settler');
  assert.equal(E.costFn(g, settler)(deep.q, deep.r), 2, 'colony ark crosses at 2/hex');
  const warship = { ...flagship, design: 'dreadnought', unitDesign: null, domain: 'space' };
  assert.equal(E.costFn(g, warship)(deep.q, deep.r), 3, 'warships cross slower (embark rules)');
  const ground = { ...flagship, design: null, unitDesign: 'marines', domain: 'ground' };
  assert.equal(E.costFn(g, ground)(deep.q, deep.r), Infinity, 'ground units never enter deep void');
  const choir = g.fleets.find(f => f.owner === 'choir');
  assert.equal(E.costFn(g, choir)(deep.q, deep.r), Infinity, 'home factions do not cross');
  const corsair = g.fleets.find(f => f.owner === 'spore');
  const homeTile = Object.values(g.tiles).find(t => t.gal === 0 && t.t !== 'hole');
  assert.equal(E.costFn(g, corsair)(homeTile.q, homeTile.r), Infinity,
    'new-world fleets stay on their continent');
  assert.match(E.TECHS.void_navigation.desc, /CARTOGRAPHY MOMENT/);
});

test('12.35.0 crossing expedition: departure, arc, attrition, mid-void, landfall, first contact', () => {
  const g = newGame(1235002);
  const p = grantVoidNav(g);
  const flagship = g.fleets.find(f => f.id === p.fleetId);
  const { rim, void: deep } = rimAndVoid(g, 1);
  /* Stage on the home rim beside deep void, then step in. */
  const homeRim = Object.values(g.tiles)
    .filter(t => t.gal === 0 && t.t !== 'hole' && SF.dist(t, deep) === 1)[0] ||
    Object.values(g.tiles).filter(t => t.gal === 0 && t.t !== 'hole')
      .sort((a, b) => SF.dist(a, deep) - SF.dist(b, deep))[0];
  teleport(g, flagship, homeRim);
  flagship.mp = 99; flagship.hp = flagship.maxHp; flagship.shield = 0;
  const hp0 = flagship.hp;
  E.act(g, p, 'move', { unitId: flagship.id, q: deep.q, r: deep.r });
  const crossing = g.newWorld.crossings.find(c => c.fleetId === flagship.id);
  assert.ok(crossing && crossing.status === 'crossing', 'expedition record created');
  assert.equal(crossing.toGal, 1);
  assert.ok(g.fx.some(f => f.type === 'banner' && /VOID CROSSING BEGINS/.test(f.text || '')),
    'telegraphed departure banner');
  assert.ok(g._beats.some(b => b.kind === 'crossing'), 'departure narration beat');
  const S = E.publicState(g);
  assert.equal(S.newWorld.crossings.length, 1, 'arc shipped to TV/phone');
  assert.ok(S.newWorld.crossings[0].dest && S.newWorld.crossings[0].origin);
  /* Attrition in the dark: cripples, never kills. */
  flagship.hp = 2;
  g.turn++; NW.tick(g, H());
  assert.equal(flagship.hp, 1, 'attrition floors at 1 hull — limp home, never lost');
  assert.ok(crossing.supply < 100, 'supply gauge drains');
  flagship.hp = hp0;
  /* Mid-void event fires once past halfway. */
  teleport(g, flagship, deep);
  crossing.totalDist = 2; crossing.midVoidDone = false;
  g.turn++; NW.tick(g, H());
  assert.ok(crossing.midVoidDone, 'mid-void event telegraphed');
  assert.ok(g.log.some(l => /midpoint of the crossing/.test(l.text)));
  /* Landfall wakes the Verdant Reach. */
  flagship.mp = 99;
  teleport(g, flagship, deep);
  E.act(g, p, 'move', { unitId: flagship.id, q: rim.q, r: rim.r });
  assert.equal(crossing.status, 'landfall');
  assert.ok(g.fx.some(f => f.type === 'banner' && /LANDFALL/.test(f.text || '')),
    'landfall banner');
  assert.ok(g.fx.some(f => f.type === 'banner' && /VERDANT REACH/.test(f.text || '')),
    'first-contact banner');
  assert.ok(g._beats.some(b => b.kind === 'first-contact' && /Mycelial Concord/.test(b.text)),
    'first-contact narration in a new voice');
  assert.ok(Chronicle.publicState(g).entries.some(e => e.type === 'first-contact'),
    'chronicle entry recorded');
  assert.equal(g.newWorld.codex.length, 4, 'codex unlocks (faction/raider/monster/mystery)');
  assert.ok(g.fleets.filter(f => f.newWorld && f.gal === 1).every(f => !f.dormant),
    'continent wakes on contact');
  assert.ok(g.fleets.filter(f => f.newWorld && f.gal === 2).every(f => f.dormant),
    'the other continent stays dormant');
  assert.equal(g.factions.mycelial.met, true);
  const S2 = E.publicState(g);
  assert.ok(S2.factions.some(f => f.id === 'mycelial'), 'faction now public');
  assert.equal(S2.newWorld.galaxies[0].contacted, true);
  assert.equal(S2.newWorld.galaxies[1].contacted, false);
});

test('12.35.0 Verdant: seeding, infection/drift/purge, Mother terraforms + shepherd', () => {
  const g = newGame(1235003);
  const p = grantVoidNav(g);
  NW.activate(g, H(), 1, p);
  const flagship = g.fleets.find(f => f.id === p.fleetId);
  const verdantTile = Object.values(g.tiles).find(t => t.gal === 1 && t.t === 'system');
  teleport(g, flagship, verdantTile);
  /* Mycelial seeding grows nodes on a timer. */
  g.turn += 5; NW.tick(g, H());
  assert.ok(g.strongholds.some(s => s.faction === 'mycelial' && s.kind === 'node'),
    'network seeds a node');
  /* Spore Corsairs infect instead of destroying. */
  const corsair = g.fleets.find(f => f.owner === 'spore');
  const adj = SF.ring(flagship.q, flagship.r, 1)
    .map(t => g.tiles[SF.key(t.q, t.r)])
    .find(t => t && t.gal === 1 && t.t !== 'hole' && !t.deepVoid);
  teleport(g, corsair, adj);
  flagship.infected = undefined;
  NW.tick(g, H());
  assert.ok(flagship.infected, 'corsair boards and infects');
  assert.ok(g.fx.some(f => /SPORE INFECTION/.test(f.text || '')), 'infection telegraphed');
  /* Purge counterplay: needs lab/biosphere colony or medevac/medic. */
  flagship.ap = 2;
  assert.throws(() => E.act(g, p, 'purgeSpores', { unitId: flagship.id }),
    /Research Lab or Planetary Biosphere/, 'purge is medical, not a button');
  g.colonies.push({ id: 'c-test', name: 'Purge Port', q: flagship.q, r: flagship.r,
    kind: 'ocean', pop: 3, tier: 2, hp: 100, maxHp: 100, buildings: ['lab'],
    wonders: [], queue: [], ownerPid: p.id, capital: false });
  E.act(g, p, 'purgeSpores', { unitId: flagship.id });
  assert.ok(!flagship.infected, 'purged beside a Research Lab');
  /* Mother of Gardens terraforms systems she passes through. */
  const mother = g.fleets.find(f => f.type === 'mother_of_gardens');
  const sys = Object.values(g.tiles).find(t => t.gal === 1 && t.t === 'system' &&
    !t.bloomed && !g.strongholds.some(s => s.q === t.q && s.r === t.r) &&
    !g.fleets.some(f => f !== mother && f.q === t.q && f.r === t.r));
  teleport(g, mother, sys);
  NW.tick(g, H());
  assert.ok(sys.bloomed && sys.sys.k === 'ocean', 'Mother blooms a living world');
  /* Shepherd counterplay + ecological memory. */
  const scout = g.fleets.find(f => f.owner === 'terran' && f.unitDesign === 'settler');
  scout.unitDesign = 'scout'; scout.domain = 'ground'; scout.embarkedOn = null;
  const nearMother = SF.ring(mother.q, mother.r, 1)
    .map(t => g.tiles[SF.key(t.q, t.r)])
    .find(t => t && t.gal === 1 && !t.deepVoid && t.t !== 'hole');
  teleport(g, scout, nearMother);
  scout.ap = 2; p.civ.resources.food = 100;
  g.newWorld.galaxies[1].monsterProvoked = true;
  E.act(g, p, 'shepherdMother', { unitId: scout.id });
  assert.equal(g.newWorld.galaxies[1].monsterProvoked, false, 'shepherded, not shot');
  assert.equal(p.civ.resources.food, 80, 'pollen lure costs 20 food');
  NW.onHostileAct(g, H(), p, mother);
  assert.equal(g.factions.mycelial.stance, 0, 'ecological harm remembered: Concord hostile');
  assert.ok(g.newWorld.galaxies[1].ecologicalHarm >= 1);
  assert.equal(g.newWorld.galaxies[1].monsterProvoked, true);
});

test('12.35.0 Ashen: auction/bounty/credit, Claimjumper theft + patrol, Kiln eats/lure/dies', () => {
  const g = newGame(1235004);
  const p = grantVoidNav(g);
  NW.activate(g, H(), 2, p);
  const flagship = g.fleets.find(f => f.id === p.fleetId);
  const ashenTile = Object.values(g.tiles).find(t => t.gal === 2 && t.t === 'system');
  teleport(g, flagship, ashenTile);
  p.civ.resources.credits = 1000;
  /* Auction opens on the five-cycle beat; bidding is diplomacy. */
  g.turn = 10; NW.tick(g, H());
  const st = g.newWorld.galaxies[2];
  assert.ok(st.auction, 'Forge auction opens after landfall');
  const floor = st.auction.bid;
  assert.throws(() => E.act(g, p, 'forgeBid', { amount: floor }), /must beat/);
  E.act(g, p, 'forgeBid', { amount: floor + 50 });
  assert.equal(st.auction.bidder, p.id);
  assert.equal(p.civ.resources.credits, 1000 - floor - 50, 'bid escrowed');
  const credit0 = st.credit;
  g.turn = st.auction.endsTurn; NW.tick(g, H());
  assert.equal(st.auction, null, 'auction closes');
  assert.ok(st.credit > credit0, 'winning raises Clan credit rating');
  /* Claimjumpers steal infrastructure; patrols stop them. */
  const infra = Object.values(g.tiles).find(t => t.gal === 2 && t.t === 'system' &&
    !g.strongholds.some(s => s.q === t.q && s.r === t.r));
  infra.structure = { id: 'extractor', ownerPid: p.id, hp: 80, level: 1 };
  const jumper = g.fleets.find(f => f.owner === 'claimjumpers');
  teleport(g, jumper, infra);
  teleport(g, flagship, Object.values(g.tiles).find(t => t.gal === 0 && t.t === 'system'));
  NW.tick(g, H());
  assert.ok(!infra.structure, 'infrastructure towed away, no shots fired');
  assert.ok(g.fx.some(f => /CLAIMJUMPERS/.test(f.text || '')), 'theft telegraphed');
  /* Bounty counterplay. */
  p.civ.resources.credits = 500;
  E.act(g, p, 'forgeBounty', {});
  assert.ok(st.bounty, 'bounty posted');
  g.turn++; NW.tick(g, H());
  assert.ok(!g.fleets.includes(jumper) || st.bounty === null, 'Clans collect the bounty');
  /* The Kiln eats belts and leaves slag; lure + radiation death. */
  const kiln = g.fleets.find(f => f.type === 'kiln');
  const belt = Object.values(g.tiles).find(t => t.gal === 2 && t.t === 'asteroid' &&
    !g.fleets.some(f => f !== kiln && f.q === t.q && f.r === t.r));
  assert.ok(belt, 'Ashen Crown has belts to eat');
  teleport(g, kiln, belt);
  NW.tick(g, H());
  assert.equal(belt.t, 'system', 'belt eaten');
  assert.ok(belt.slag && belt.sys.k === 'forge' && belt.rich === 5, 'slag system left behind');
  const belt2 = Object.values(g.tiles).find(t => t.gal === 2 && t.t === 'asteroid');
  teleport(g, flagship, SF.ring(kiln.q, kiln.r, 2)
    .map(t => g.tiles[SF.key(t.q, t.r)])
    .find(t => t && !t.deepVoid && t.t !== 'hole') || kiln);
  flagship.ap = 2; p.civ.resources.alloys = 100;
  E.act(g, p, 'lureKiln', { unitId: flagship.id, q: belt2.q, r: belt2.r });
  assert.deepEqual(kiln.lureTarget, { q: belt2.q, r: belt2.r }, 'Kiln lured to a belt');
  const alloys0 = p.civ.resources.alloys;
  E.killEnemy(g, kiln, p);
  assert.equal(p.civ.resources.alloys, alloys0 + 150, 'alloy heart looted');
  assert.equal(g.tiles[SF.key(kiln.q, kiln.r)].hazard, 'radiation',
    'killing the Kiln releases a radiation storm');
  assert.ok(st.monsterDead);
});

test('12.35.0 advisor landfall directives name the counterplay', () => {
  const g = newGame(1235005);
  const p = g.players[0];
  p.techs = ['gravmap', 'slip'];
  let cards = Advisor.recommend(g, p);
  assert.ok(cards.some(c => c.id === 'void-nav-next'), 'pre-tech: research directive');
  grantVoidNav(g);
  g.colonies.push({ id: 'c-home', name: 'Home', q: g.beaconPos.q, r: g.beaconPos.r,
    kind: 'ocean', pop: 4, tier: 2, hp: 100, maxHp: 100,
    buildings: ['shipyard', 'lab', 'barracks', 'farm'], wonders: [], queue: [],
    ownerPid: p.id, capital: true });
  cards = Advisor.recommend(g, p);
  assert.ok(cards.some(c => c.id === 'launch-crossing'), 'post-tech: launch directive');
  NW.activate(g, H(), 1, p);
  const flagship = g.fleets.find(f => f.id === p.fleetId);
  teleport(g, flagship, Object.values(g.tiles).find(t => t.gal === 1 && t.t === 'system'));
  flagship.infected = { turn: g.turn, gal: 1 };
  cards = Advisor.recommend(g, p);
  assert.ok(cards.some(c => c.id === 'spore-purge' && /Research Lab/.test(c.body)),
    'infection card names the purge');
  assert.ok(cards.some(c => c.id === 'landfall-colony-1'),
    'landfall colony directive');
});

test('12.35.0 silhouettes: new roster via Phase 5 system, distinct families', () => {
  const roster = {
    concord_tender: 'tendril', spore_corsair: 'pod',
    mother_of_gardens: 'bloom', forge_mercenary: 'anvil',
    claimjumper: 'hook', kiln: 'furnace'
  };
  const families = new Set();
  for (const [type, family] of Object.entries(roster)) {
    const art = ART.unitArt({ unitType: type, type: E.UNITS[type].n, owner: 'mycelial' });
    assert.equal(art.id, type, type);
    assert.equal(art.family, family, `${type} body plan`);
    families.add(art.family);
    assert.ok(art.hull.length >= 12, 'real polygon, not a triangle');
  }
  assert.equal(families.size, 6, 'six distinct silhouettes — not reskins');
  assert.ok(ART.unitArt({ type: 'Mother of Gardens', owner: 'mycelial' }).scale >
    ART.unitArt({ type: 'Spore Corsair', owner: 'spore' }).scale,
    'monster screen presence ∝ threat');
  assert.equal(ART.GRAMMAR.mycelial, 'organic');
  assert.equal(ART.GRAMMAR.forge, 'anvil');
  assert.ok(ART.FC.mycelial && ART.FC.forge && ART.FC.spore && ART.FC.claimjumpers);
});

test('12.35.0 TV/phone arcs + counterplay UI wired', () => {
  const tv = read('public/tv.js'), play = read('public/play.js'), art = read('public/art.js');
  assert.match(tv, /drawCrossingArcs\(ctx, \(S\.newWorld/);
  assert.ok((tv.match(/drawCrossingArcs/g) || []).length >= 2,
    'arcs at galaxy and universe altitude');
  assert.match(tv, /mycelial: \{ pitch/, 'Concord narration voice');
  assert.match(tv, /SPORE INFECTION|f\.infected/, 'infection marker on TV');
  assert.match(play, /drawCrossingArcs\(g, \(S\.newWorld/, 'phone arcs');
  for (const action of ['purgeSpores', 'shepherdMother', 'forgeBid', 'forgeBounty', 'lureKiln']) {
    assert.ok(play.includes(action), `phone action ${action}`);
  }
  assert.match(art, /function drawCrossingArcs/);
  /* Minimap model carries arcs; drawMinimap renders them. */
  const g = newGame(1235006);
  const p = grantVoidNav(g);
  const flagship = g.fleets.find(f => f.id === p.fleetId);
  NW.startCrossing(g, H(), p, flagship, 0);
  const S = E.publicState(g);
  const model = ART.minimapModel(S);
  assert.equal(model.arcs.length, 1, 'minimap arc model');
  assert.ok(model.arcs[0].from && model.arcs[0].to && model.arcs[0].cur);
});

test('12.35.0 old saves unaffected: single-galaxy inert, multi upgrade seeds dormant', () => {
  const legacy = newGame(777, { multiGalaxy: false });
  assert.equal(legacy.newWorld.multi, false);
  assert.equal(legacy.fleets.filter(f => f.newWorld).length, 0,
    'no New World content carved into a legacy save');
  const S = E.publicState(legacy);
  assert.equal(S.newWorld.multi, false);
  assert.deepEqual(S.newWorld.crossings, []);
  /* Upgrade path on a Phase 2–6 style multi save (no newWorld field). */
  const g = newGame(1235007);
  delete g.newWorld;
  g.fleets = g.fleets.filter(f => !f.newWorld);
  E.upgrade(g);
  assert.equal(g.newWorld.multi, true);
  assert.ok(g.fleets.filter(f => f.newWorld).every(f => f.dormant),
    'upgrade seeds dormant continents');
  assert.equal(g.universeMap.galaxies[1].name, 'The Verdant Reach',
    'canonical names applied on upgrade');
  /* Idempotent: second upgrade does not duplicate the roster. */
  const n = g.fleets.filter(f => f.newWorld).length;
  E.upgrade(g);
  assert.equal(g.fleets.filter(f => f.newWorld).length, n);
});

test('12.35.0 versions track across server and apps', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.35.0');
  for (const mod of ['android/app/build.gradle', 'androidtv/app/build.gradle']) {
    const gradle = read(mod);
    assert.match(gradle, /versionCode 12350/, mod);
    assert.match(gradle, /versionName ['\"]12\.35\.0['\"]/, mod);
  }
  assert.ok(fs.existsSync(path.join(root, 'CHANGELOG-12.35.0.md')), 'changelog present');
  assert.ok(fs.existsSync(path.join(root, 'new-world.js')), 'module present');
});
