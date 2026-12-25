'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const Turn = require('../turn');
const Galaxy = require('../galaxy');

function foundedGame(seed) {
  const g = E.createGame(seed, []);
  const p = E.addPlayer(g, 'Test Captain', 'Vanguard', {});
  const settler = g.fleets.find(f => f.playerId === p.id && f.unitDesign === 'settler');
  const site = Object.values(g.tiles).find(t => t.t === 'system' &&
    !g.colonies.some(c => c.q === t.q && c.r === t.r) &&
    !g.strongholds.some(s => s.q === t.q && s.r === t.r));
  settler.q = site.q; settler.r = site.r; settler.ap = 1;
  E.act(g, p, 'colonize', { unitId: settler.id });
  Galaxy.ensure(g);
  g.galaxy.victories = ['ascension', 'economic', 'military', 'diplomatic'];
  g.galaxy.sandbox = false;
  return { g, p, capital: g.colonies.find(c => c.ownerPid === p.id && c.capital) };
}

function beast(over = {}) {
  return { id: 'lev-test', owner: 'leviathan', type: 'Void Leviathan', name: 'Void Leviathan',
    q: 10, r: 10, hp: 307, maxHp: 814, shield: 50, maxShield: 70, atk: 19, move: 2,
    vision: 4, range: 1, mp: 0, ap: 0, phase: 2, doom: true, boss: true, ...over };
}

test('12.24 Leviathan never gains nemesis buffs or heals from kills', () => {
  const { g, p } = foundedGame(122410);
  const lev = beast();
  g.fleets.push(lev);
  // Twelve kills fed it to 1,508 max hull in the 12.23 replay.
  for (let i = 0; i < 12; i++) E.makeNemesis(g, lev, p);
  assert.equal(lev.maxHp, 814, 'max hull unchanged by kills');
  assert.equal(lev.hp, 307, 'no nemesis heal');
  assert.equal(lev.atk, 19, 'no nemesis attack buff');
  assert.equal(lev.nem, undefined, 'boss never becomes a nemesis');
  // Ordinary enemies still rise as nemeses.
  const raider = { id: 'r1', owner: 'choir', name: 'Choir Drone', q: 5, r: 5,
    hp: 40, maxHp: 60, shield: 0, maxShield: 10, atk: 8 };
  g.fleets.push(raider);
  E.makeNemesis(g, raider, p);
  assert.ok(raider.nem && raider.nem.rank === 1, 'ordinary enemy still becomes nemesis');
  assert.ok(raider.maxHp > 60, 'ordinary nemesis still buffed');
});

test('12.24 engage order closes and attacks without pausing for contact', () => {
  const { g, p, capital } = foundedGame(122411);
  const ship = g.fleets.find(f => f.playerId === p.id && (f.atk || 0) > 0 && f.unitDesign !== 'settler');
  // Find a clear approach lane: ship 5 hexes from a hostile.
  let placed = false;
  for (const t of Object.values(g.tiles)) {
    if (t.t === 'hole') continue;
    const dest = g.tiles[`${t.q + 5},${t.r}`];
    if (dest && dest.t !== 'hole') { ship.q = t.q; ship.r = t.r; placed = { q: t.q + 5, r: t.r }; break; }
  }
  assert.ok(placed, 'approach lane found');
  const foe = { id: 'foe1', owner: 'choir', type: 'Drone', name: 'Choir Drone',
    q: placed.q, r: placed.r, hp: 500, maxHp: 500, shield: 0, maxShield: 0,
    atk: 5, move: 2, vision: 2, range: 1, mp: 0, ap: 0, ev: 0 };
  g.fleets.push(foe);
  ship.move = 3; ship.range = 2; ship.ap = 2; ship.mp = 3;
  E.explore(g, foe.q, foe.r, 3);
  E.act(g, p, 'unitOrder', { id: ship.id, order: 'engage', targetId: foe.id });
  assert.equal(ship.orders.mode, 'engage');
  assert.equal(ship.orders.engage, true);
  let damaged = false;
  for (let turn = 0; turn < 8 && foe.hp > 0; turn++) {
    ship.ap = 2; ship.mp = ship.move;
    Turn.executePlayerOrders(g);
    assert.notEqual(ship.orders.mode, 'paused', 'engage never pauses for hostile contact');
    if (foe.hp < 500) damaged = true;
    if (damaged && Math.abs(ship.q - foe.q) + Math.abs(ship.r - foe.r) <= 4) break;
  }
  assert.ok(damaged, 'engage order reached the hostile and attacked');
});

test('12.24 travel path still pauses; path to a hostile hex is an attack order', () => {
  const { g, p } = foundedGame(122412);
  const ship = g.fleets.find(f => f.playerId === p.id && (f.atk || 0) > 0 && f.unitDesign !== 'settler');
  let lane = null;
  for (const t of Object.values(g.tiles)) {
    if (t.t === 'hole') continue;
    const dest = g.tiles[`${t.q + 6},${t.r}`];
    if (dest && dest.t !== 'hole') { lane = t; break; }
  }
  assert.ok(lane);
  ship.q = lane.q; ship.r = lane.r; ship.move = 3; ship.vision = 2; ship.ap = 2;
  const foe = { id: 'foe2', owner: 'choir', type: 'Drone', name: 'Choir Drone',
    q: lane.q + 3, r: lane.r, hp: 200, maxHp: 200, shield: 0, maxShield: 0,
    atk: 5, move: 2, vision: 2, range: 1, mp: 0, ap: 0, ev: 0 };
  g.fleets.push(foe);
  // Plain travel order past the hostile: pauses for contact.
  E.act(g, p, 'unitOrder', { id: ship.id, order: 'path', q: lane.q + 6, r: lane.r });
  assert.equal(ship.orders.engage, false, 'travel order is not an attack order');
  Turn.executePlayerOrders(g);
  assert.equal(ship.orders.mode, 'paused', 'travel still pauses for hostile contact');
  assert.equal(ship.orders.reason, 'hostile contact');
  // Path order onto the hostile's own hex: attack intent, no pause.
  ship.q = lane.q; ship.r = lane.r;
  E.act(g, p, 'unitOrder', { id: ship.id, order: 'path', q: foe.q, r: foe.r });
  assert.equal(ship.orders.engage, true, 'path to hostile hex carries engage intent');
  Turn.executePlayerOrders(g);
  assert.notEqual(ship.orders.mode, 'paused', 'attack-intent path does not pause');
});

test('12.24 Ascension takes precedence over Economic when both are ready', () => {
  const { g, p } = foundedGame(122413);
  p.techs = [...new Set([...(p.techs || []), 'descent', 'void_navigation', 'exoticdrive'])];
  g.galaxy.endgame = { unlocked: true, progress: { [p.id]: 3 } };
  p.civ.resources = { credits: 9000, alloys: 3000, crystals: 2000, food: 500, influence: 100 };
  p.techs = Object.keys(E.TECHS);
  const proto = g.fleets.find(f => f.playerId === p.id && (f.atk || 0) > 0);
  for (let i = 0; i < 60; i++) g.fleets.push({ ...proto, id: 'prec' + i, unitDesign: 'gunboat', hp: 50 });
  assert.ok(E.civilizationScore(g, p.id) >= 1500, 'economic threshold also met');
  // Gate still holds before the doom resolves.
  g.turn = 44; g.doom.turn = 45; g.doom.spawned = false; g.doom.defeated = false;
  Turn.checkEnd(g);
  assert.equal(g.phase, 'play', 'gate holds with both victories ready');
  // 12.36.0: gate no longer lifts at doom+15 (turn 60) with the
  // Leviathan alive — that fired Economic Dominance in playtests.
  g.turn = 60; g.doom.spawned = true;
  Turn.checkEnd(g);
  assert.equal(g.phase, 'play', 'gate holds at turn 60 while Leviathan alive');
  // Gate lifts when the Leviathan falls: Ascension fires, not Economic.
  g.doom.defeated = true;
  Turn.checkEnd(g);
  assert.equal(g.phase, 'victory');
  assert.equal(g.victory.title, 'TECHNOLOGICAL ASCENSION');
});

test('12.24 upkeep steepened: excess bleeds, task force inside allowance free', () => {
  const { g, p, capital } = foundedGame(122414);
  capital.pop = 13;
  for (let i = 0; i < 3; i++) g.colonies.push({ ...capital, id: 'col' + i, capital: false, pop: 9, buildings: ['shipyard'], queue: [] });
  // Allowance: 4 + 3*4 + floor(40/3) = 29.
  const proto = g.fleets.find(f => f.playerId === p.id && (f.atk || 0) > 0);
  const existing = g.fleets.filter(f => f.playerId === p.id && (f.atk || 0) > 0 && f.unitDesign !== 'settler').length;
  for (let i = existing; i < 34; i++) g.fleets.push({ ...proto, id: 'w' + i, unitDesign: 'gunboat', noncombatant: false, mercenary: false, hp: 50 });
  p.civ.resources = { credits: 100000, alloys: 100000, crystals: 100000, food: 500, influence: 50 };
  Turn.produce(g);
  assert.equal(p.fleetUpkeep.allowance, 29);
  assert.equal(p.fleetUpkeep.excess, 5);
  assert.equal(p.fleetUpkeep.credits, 85, '5 over = 85 credits/cycle (was 42)');
  assert.equal(p.fleetUpkeep.alloys, 13);
  assert.equal(p.fleetUpkeep.crystals, 4);
  const pub = E.publicState(g).players.find(x => x.id === p.id);
  assert.deepEqual(pub.fleetUpkeep, p.fleetUpkeep, 'public state upkeep exact');
  // 25-ship task force: inside allowance, pays nothing.
  g.fleets = g.fleets.filter(f => !String(f.id).startsWith('w'));
  const keep = g.fleets.filter(f => f.playerId === p.id && (f.atk || 0) > 0 && f.unitDesign !== 'settler');
  for (let i = keep.length; i < 25; i++) g.fleets.push({ ...proto, id: 't' + i, unitDesign: 'destroyer', noncombatant: false, mercenary: false, hp: 66 });
  Turn.produce(g);
  assert.equal(p.fleetUpkeep.excess, 0, 'task force inside allowance');
  assert.equal(p.fleetUpkeep.credits, 0);
});

test('12.24 Leviathan fight is costly but winnable without nemesis feeding', () => {
  const { g, p } = foundedGame(122415);
  // Prepared 24-ship task force vs the 814-hull Leviathan, repeated
  // trials: ships attack each cycle, then roar + devouring strikes.
  const comp = { destroyer: 8, cruiser: 6, missile_frigate: 6, dreadnought: 4 };
  let kills = 0, totalLosses = 0;
  const trials = 40;
  for (let trial = 0; trial < trials; trial++) {
    g.fleets = g.fleets.filter(f => f.playerId !== p.id);
    const lev = beast({ hp: 814, shield: 139, maxShield: 139, atk: 15, phase: 1 });
    g.fleets.push(lev);
    const ships = [];
    let i = 0;
    for (const [design, n] of Object.entries(comp)) {
      const d = E.SHIP_DESIGNS[design];
      for (let k = 0; k < n; k++, i++) {
        const s = { id: 'sim' + trial + '-' + i, owner: 'terran', playerId: p.id,
          name: design + ' ' + i, unitDesign: design, design,
          q: 10 + (i % 5) - 2, r: 10 + (Math.floor(i / 5) % 5) - 2,
          hp: d.hp, maxHp: d.hp, shield: d.shield, maxShield: d.shield,
          atk: d.atk, move: d.move, vision: d.vision, range: d.range, mp: 0, ap: 2, ev: 0 };
        ships.push(s); g.fleets.push(s);
      }
    }
    let turn = 0;
    while (lev.hp > 0 && ships.some(s => s.hp > 0) && turn < 15) {
      turn++;
      for (const s of ships) if (s.hp > 0 && lev.hp > 0) E.strike(g, s, lev, {});
      if (lev.hp > 0) Turn.leviathanRoar(g);
      assert.equal(lev.maxHp, 814, 'max hull never grows during the fight');
    }
    if (lev.hp <= 0) kills++;
    totalLosses += ships.filter(s => s.hp <= 0).length;
    g.fleets = g.fleets.filter(f => f !== lev && !ships.includes(f));
  }
  assert.ok(kills >= trials * 0.9, `prepared force kills it (${kills}/${trials})`);
  const avgLosses = totalLosses / trials;
  assert.ok(avgLosses >= 1 && avgLosses <= 15,
    `fight costs ships but is not a wipe (avg ${avgLosses.toFixed(1)} losses)`);
});
