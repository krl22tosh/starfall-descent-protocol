'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const Turn = require('../turn');
const Advisor = require('../advisor');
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

function ascensionReady(g, p) {
  p.techs = [...new Set([...(p.techs || []), 'descent', 'void_navigation', 'exoticdrive'])];
  g.galaxy.endgame = { unlocked: true, progress: { [p.id]: 3 } };
}

test('12.23 Ascension cannot win before the Leviathan (turn-42 replay bug)', () => {
  const { g, p } = foundedGame(122310);
  ascensionReady(g, p);
  g.turn = 42; g.doom.turn = 45; g.doom.spawned = false; g.doom.defeated = false;
  Turn.checkEnd(g);
  assert.equal(g.phase, 'play', 'no Ascension victory three cycles before awakening');
  const cards = Advisor.recommend(g, p);
  assert.ok(cards.some(c => c.id === 'victory-gate' && /Leviathan must fall first/.test(c.title)),
    'advisor explains the gate as story');
  // Awakened but alive, inside the 15-cycle window: still gated.
  g.turn = 50; g.doom.spawned = true;
  Turn.checkEnd(g);
  assert.equal(g.phase, 'play', 'no victory while Leviathan alive inside gate window');
  // Kill it: victory fires.
  g.doom.defeated = true;
  Turn.checkEnd(g);
  assert.equal(g.phase, 'victory');
  assert.equal(g.victory.title, 'TECHNOLOGICAL ASCENSION');
});

test('12.36.0 victories stay gated while Leviathan lives (no doom+15 release)', () => {
  // 12.23 released the gate 15 cycles after awakening; in standard mode
  // that is turn 60 exactly, and Economic Dominance fired there with the
  // Leviathan alive in three Christmas-playtest campaigns. Karl's call
  // 2026-12-25: gate on the Leviathan actually being defeated.
  const { g, p } = foundedGame(122311);
  ascensionReady(g, p);
  g.turn = 60; g.doom.turn = 45; g.doom.spawned = true; g.doom.defeated = false;
  Turn.checkEnd(g);
  assert.equal(g.phase, 'play', 'no victory at doom+15 while Leviathan alive');
  g.turn = 90;
  Turn.checkEnd(g);
  assert.equal(g.phase, 'play', 'still gated at turn 90 while Leviathan alive');
  g.doom.defeated = true;
  Turn.checkEnd(g);
  assert.equal(g.phase, 'victory', 'defeating the Leviathan unlocks victory');
  assert.equal(g.victory.title, 'TECHNOLOGICAL ASCENSION');
});

test('12.23 Economic Dominance gate verified with score above threshold', () => {
  const { g, p } = foundedGame(122312);
  g.turn = 49; g.doom.turn = 45; g.doom.spawned = true; g.doom.defeated = false;
  p.civ.resources = { credits: 9000, alloys: 3000, crystals: 2000, food: 500, influence: 100 };
  // Push civilization score past 1500 with techs and warships.
  p.techs = Object.keys(E.TECHS);
  const proto = g.fleets.find(f => f.playerId === p.id && (f.atk || 0) > 0);
  for (let i = 0; i < 60; i++) g.fleets.push({ ...proto, id: 'econ' + i, unitDesign: 'gunboat', hp: 50 });
  assert.ok(E.civilizationScore(g, p.id) >= 1500, `score ${E.civilizationScore(g, p.id)} above threshold`);
  Turn.checkEnd(g);
  assert.equal(g.phase, 'play', 'credits >5000 pre-Leviathan does not win');
  g.doom.defeated = true;
  Turn.checkEnd(g);
  assert.equal(g.phase, 'victory');
  assert.equal(g.victory.title, 'ECONOMIC DOMINANCE');
});

test('12.23 upkeep binds: 45 warships bleed, task force fits allowance', () => {
  const { g, p, capital } = foundedGame(122313);
  // Developed civilization: 4 colonies, total population 40.
  capital.pop = 13;
  for (let i = 0; i < 3; i++) g.colonies.push({ ...capital, id: 'col' + i, capital: false, pop: 9, buildings: ['shipyard'], queue: [] });
  const proto = g.fleets.find(f => f.playerId === p.id && (f.atk || 0) > 0);
  const existing = g.fleets.filter(f => f.playerId === p.id && (f.atk || 0) > 0 && f.unitDesign !== 'settler').length;
  for (let i = existing; i < 45; i++) g.fleets.push({ ...proto, id: 'w' + i, unitDesign: 'gunboat', noncombatant: false, mercenary: false, hp: 50 });
  p.civ.resources = { credits: 100000, alloys: 100000, crystals: 100000, food: 500, influence: 50 };
  Turn.produce(g);
  assert.equal(p.fleetUpkeep.warships, 45);
  assert.ok(p.fleetUpkeep.allowance >= 25 && p.fleetUpkeep.allowance <= 32,
    `allowance ${p.fleetUpkeep.allowance} supports a task force, not an armada`);
  assert.ok(p.fleetUpkeep.excess >= 13, `excess ${p.fleetUpkeep.excess}`);
  assert.ok(p.fleetUpkeep.credits >= 150, `45-ship upkeep ${p.fleetUpkeep.credits} credits/cycle bleeds`);
  assert.ok(p.fleetUpkeep.alloys >= 20 && p.fleetUpkeep.crystals >= 3, 'multi-resource cost');
  const pub = E.publicState(g).players.find(x => x.id === p.id);
  assert.deepEqual(pub.fleetUpkeep, p.fleetUpkeep, 'public state upkeep exact');
  // A 20-ship task force pays nothing.
  g.fleets = g.fleets.filter(f => !String(f.id).startsWith('w'));
  const keep = g.fleets.filter(f => f.playerId === p.id && (f.atk || 0) > 0 && f.unitDesign !== 'settler');
  for (let i = keep.length; i < 20; i++) g.fleets.push({ ...proto, id: 't' + i, unitDesign: 'destroyer', noncombatant: false, mercenary: false, hp: 66 });
  Turn.produce(g);
  assert.equal(p.fleetUpkeep.excess, 0, 'task force inside allowance');
  assert.equal(p.fleetUpkeep.credits, 0);
});

test('12.23 Leviathan return fire kills attackers, scaling by phase', () => {
  const { g, p } = foundedGame(122314);
  const beast = { id: 'lev-test', owner: 'leviathan', type: 'Void Leviathan', name: 'Void Leviathan',
    q: 10, r: 10, hp: 814, maxHp: 814, shield: 139, maxShield: 139, atk: 15, move: 2, vision: 4, range: 1, mp: 0, ap: 0, phase: 1 };
  g.fleets.push(beast);
  const proto = g.fleets.find(f => f.playerId === p.id && (f.atk || 0) > 0);
  const ships = [];
  for (let i = 0; i < 12; i++) {
    const s = { ...proto, id: 'atk' + i, name: 'Gunboat ' + i, unitDesign: 'gunboat',
      q: 10 + (i % 3) - 1, r: 10 + Math.floor(i / 3) - 1, hp: 38, maxHp: 38, shield: 8, maxShield: 8, atk: 7, newCaptainShield: false };
    ships.push(s); g.fleets.push(s);
  }
  // Phase 1: roar reaches radius 3, 2 devouring strikes of 32.
  Turn.leviathanRoar(g);
  const damaged = ships.filter(s => s.hp < 38 || s.shield < 8);
  assert.ok(damaged.length >= 10, `roar hit the formation (${damaged.length}/12 damaged)`);
  // Phase 3: 4 strikes of 52 — gunboats die.
  beast.hp = 200; // <=33% of 814
  const aliveBefore = ships.filter(s => s.hp > 0).length;
  Turn.leviathanRoar(g);
  const dead = ships.filter(s => s.hp <= 0).length;
  assert.ok(dead >= 2, `phase-3 return fire killed ${dead} ships (alive ${aliveBefore} -> ${ships.filter(s => s.hp > 0).length})`);
  assert.equal(beast.phase, 3);
});

test('12.23 faction capitals respect pop cap and tier up like player cities', () => {
  const { g } = foundedGame(122315);
  const choir = { id: 'choir-cap', name: 'Hive Alpha', q: 3, r: 3, kind: 'rocky', pop: 10,
    hp: 80, maxHp: 80, buildings: ['shipyard'], wonders: [], growth: 0, capital: true,
    ownerFaction: 'choir', founder: 'The Choir', queue: [], specialty: 'industrial', tier: 1 };
  g.colonies.push(choir);
  g.factions.choir.aiCiv = { credits: 500, alloys: 200, crystals: 50, food: 500, influence: 10, research: 0, techs: [], policy: 'balanced', coloniesFounded: 1 };
  Turn.produce(g);
  assert.ok(choir.tier >= 5, `faction capital tiered up to ${choir.tier} at pop ${choir.pop}`);
  const cap = 5 + 2 + (choir.buildings.includes('housing') ? 3 : 0) + (choir.tier - 1) * 2;
  assert.ok(choir.pop <= cap, `pop ${choir.pop} within cap ${cap}`);
  assert.ok(choir.maxHp > 80, `hull scaled with tier (${choir.maxHp})`);
  const pub = E.publicState(g).colonies.find(c => c.id === 'choir-cap');
  assert.equal(pub.tier, choir.tier, 'public state shows faction tier');
  assert.ok(pub.territoryRadius >= 2, 'territory expands with tier');
});
