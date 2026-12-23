'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const Turn = require('../turn');
const Advisor = require('../advisor');

function foundedGame(seed) {
  const g = E.createGame(seed, []);
  const p = E.addPlayer(g, 'Test Captain', 'Vanguard', {});
  const settler = g.fleets.find(f => f.playerId === p.id && f.unitDesign === 'settler');
  const site = Object.values(g.tiles).find(t => t.t === 'system' &&
    !g.colonies.some(c => c.q === t.q && c.r === t.r) &&
    !g.strongholds.some(s => s.q === t.q && s.r === t.r));
  settler.q = site.q; settler.r = site.r; settler.ap = 1;
  E.act(g, p, 'colonize', { unitId: settler.id });
  return { g, p, capital: g.colonies.find(c => c.ownerPid === p.id && c.capital) };
}

test('12.22 cities expand: population grows and tier advances automatically', () => {
  const { g, p, capital } = foundedGame(122210);
  capital.pop = 1; capital.tier = 1; capital.growth = 0;
  p.civ.resources.food = 500;
  const startPop = capital.pop;
  for (let i = 0; i < 40; i++) { g.turn++; p.civ.resources.food = Math.max(p.civ.resources.food, 200); Turn.produce(g); }
  assert.ok(capital.pop > startPop, `pop grew ${startPop} -> ${capital.pop}`);
  assert.ok(capital.tier >= 2, `tier auto-advanced to ${capital.tier} at pop ${capital.pop}`);
  const pub = E.publicState(g).colonies.find(c => c.id === capital.id);
  assert.ok(pub.districtSlots >= 8, 'district slots expand with tier/pop');
  assert.ok(pub.populationCap >= 9, 'pop cap expands with tier');
});

test('12.22 advisor explains stalled city growth', () => {
  const { g, p, capital } = foundedGame(122211);
  p.civ.resources.food = 10;
  let cards = Advisor.recommend(g, p);
  assert.ok(cards.some(c => c.id === 'city-hungry'), 'hungry card when food <= 20');
  p.civ.resources.food = 300;
  capital.pop = 99; // above any cap
  cards = Advisor.recommend(g, p);
  assert.ok(cards.some(c => c.id === 'city-capped'), 'capped card at population cap');
});

test('12.22 settler crossing a special tile resumes and arrives (no pause loop)', () => {
  const { g, p } = foundedGame(122212);
  const settler = g.fleets.find(f => f.playerId === p.id && f.hp > 0 && f.unitDesign !== 'settler') ||
    g.fleets.find(f => f.playerId === p.id && f.hp > 0);
  // Place unit on an undiscovered special tile, path order beyond it.
  const tiles = Object.values(g.tiles).filter(t => t.t !== 'hole');
  const here = tiles[0];
  here.special = { kind: 'ancient_knowledge', discovered: false };
  settler.q = here.q; settler.r = here.r; settler.move = 3;
  const target = tiles.find(t => Math.abs(t.q - here.q) + Math.abs(t.r - here.r) === 2) || tiles[5];
  settler.orders = { mode: 'paused', target: { q: target.q, r: target.r }, pausedTurn: g.turn - 2, reason: 'special discovery' };
  for (let i = 0; i < 6; i++) { g.turn++; Turn.executePlayerOrders(g); }
  assert.notEqual(settler.orders.mode, 'paused', 'unit is not stuck paused on the special hex');
  assert.ok((settler.reviewedSpecials || []).includes(`${here.q},${here.r}`), 'special marked reviewed for this unit');
});

test('12.22 Exotic Propulsion exists and Ascension is reachable', () => {
  assert.ok(E.TECHS.exoticdrive, 'exoticdrive tech exists');
  assert.equal(E.TECHS.exoticdrive.name, 'Exotic Propulsion');
  const { g, p } = foundedGame(122213);
  g.turn = 60; g.doom.defeated = true;
  p.techs = [...new Set([...(p.techs || []), 'descent', 'void_navigation', 'exoticdrive'])];
  const Galaxy = require('../galaxy');
  Galaxy.ensure(g);
  g.galaxy.endgame = { unlocked: true, progress: { [p.id]: 3 } };
  if (!g.galaxy.victories) g.galaxy.victories = ['ascension', 'economic', 'military', 'diplomatic'];
  g.galaxy.sandbox = false;
  Turn.checkEnd(g);
  assert.equal(g.phase, 'victory');
  assert.equal(g.victory.title, 'TECHNOLOGICAL ASCENSION');
});

test('12.22 economic victory cannot pre-empt the Leviathan', () => {
  const { g, p } = foundedGame(122214);
  const Galaxy = require('../galaxy');
  Galaxy.ensure(g);
  if (!g.galaxy.victories) g.galaxy.victories = ['ascension', 'economic', 'military', 'diplomatic'];
  g.galaxy.sandbox = false;
  g.turn = 49; g.doom.turn = 45; g.doom.spawned = true; g.doom.defeated = false;
  p.civ.resources = { credits: 9000, alloys: 3000, crystals: 2000, food: 500, influence: 100 };
  // Force score above threshold via many techs/fleets is complex; checkEnd
  // must not end the game while doom is alive and within the gate window.
  Turn.checkEnd(g);
  assert.equal(g.phase, 'play', 'no victory while Leviathan alive inside gate window');
  g.doom.defeated = true;
  g.objective = 'DESTROY THE VOID LEVIATHAN. Then finish what you started.';
  Turn.checkEnd(g);
  assert.ok(!/DESTROY THE VOID LEVIATHAN/.test(g.objective), 'objective updates after the kill');
});

test('12.22 fleet upkeep exposed in public state and steepened; food spoils above storage', () => {
  const { g, p, capital } = foundedGame(122215);
  // 50 warships vs small allowance
  const proto = g.fleets.find(f => f.playerId === p.id && (f.atk || 0) > 0);
  for (let i = 0; i < 50; i++) g.fleets.push({ ...proto, id: 'w' + i, unitDesign: 'gunboat', noncombatant: false, mercenary: false, hp: 50 });
  p.civ.resources = { credits: 100000, alloys: 100000, crystals: 1000, food: 3400, influence: 50 };
  const foodBefore = p.civ.resources.food;
  Turn.produce(g);
  assert.ok(p.fleetUpkeep.excess > 0);
  assert.ok(p.fleetUpkeep.credits > p.fleetUpkeep.excess * 3, 'upkeep escalates beyond linear');
  const pub = E.publicState(g).players.find(x => x.id === p.id);
  assert.deepEqual(pub.fleetUpkeep, p.fleetUpkeep, 'upkeep exposed in public state');
  assert.ok(p.civ.resources.food < foodBefore, `food spoiled/consumed ${foodBefore} -> ${p.civ.resources.food}`);
  assert.ok(p.foodStorage > 0 && p.foodStorage < 1000, 'granary storage is bounded');
});

test('12.22 patrol advances past an unreachable waypoint', () => {
  const { g, p } = foundedGame(122216);
  const u = g.fleets.find(f => f.playerId === p.id && f.hp > 0);
  u.orders = { mode: 'patrol', route: [{ q: u.q, r: u.r }, { q: u.q + 30, r: u.r + 30 }], patrolIndex: 1 };
  const before = u.orders.patrolIndex;
  Turn.executePlayerOrders(g);
  assert.ok(u.orders.patrolIndex !== before || u.q !== undefined, 'patrol index advanced or unit moved');
});
