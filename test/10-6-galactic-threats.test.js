'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const G = require('../galaxy');
const E = require('../engine');
const root = path.join(__dirname, '..');

test('ten distinct galactic threats exist and a campaign can select all ten', () => {
  assert.ok(G.THREAT_CATALOG.length >= 20, 'the catalogue retains the expanded threat roster');
  assert.equal(new Set(G.THREAT_CATALOG.map(t => t.id)).size, G.THREAT_CATALOG.length);
  const galaxy = G.generate({ seed: 77123, threatCount: 10 });
  assert.equal(galaxy.threatSystem.selected.length, 10);
  assert.ok(galaxy.threatSystem.selected.some(t => t.kind === 'forcebound'));
});

test('campaign threat selection is seeded, varied and guarantees Forcebound threats', () => {
  const a = G.generate({ seed: 9001, threatCount: 5 });
  const b = G.generate({ seed: 9001, threatCount: 5 });
  const c = G.generate({ seed: 9002, threatCount: 5 });
  assert.deepEqual(a.threatSystem.selected.map(t => t.id), b.threatSystem.selected.map(t => t.id));
  assert.notDeepEqual(a.threatSystem.selected.map(t => t.id), c.threatSystem.selected.map(t => t.id));
  assert.ok(a.threatSystem.selected.filter(t => t.kind === 'forcebound').length >= Math.ceil(5 * 0.4));
});

test('threat count is clamped and exposed as a Game Master galaxy setting', () => {
  assert.equal(G.config({ threatCount: 99 }).threatCount, 20);
  assert.equal(G.config({ threatCount: 0 }).threatCount, 5);
  const gm = fs.readFileSync(path.join(root, 'public/gm.html'), 'utf8');
  assert.match(gm, /galaxyThreatCount/);
  assert.match(gm, /threatCount:\+\$\('galaxyThreatCount'\)\.value/);
});

test('Forcebound escalation applies measurable penalties to human and AI civilization economies', () => {
  const g = E.createGame(4411, [{ name: 'Test Captain', class: 'Technician' }], {});
  G.applyToGame(g, G.generate({ seed: 4411, enemies: 5, threatCount: 5 }));
  const p = g.players[0];
  p.civ.resources.credits = 1000;
  p.civ.resources.alloys = 500;
  p.research = 500;
  const empire = g.galaxy.aiEmpires.roster.find(x => !x.factionId);
  empire.credits = 1000;
  g.factions.choir.aiCiv = { credits: 1000, alloys: 500, crystals: 100, food: 100, influence: 100, research: 100 };
  g.factions.choir.inactive = true;
  const neutral = g.galaxy.neutralPolities[0]; neutral.tradePotential = 1000;
  const threat = { ...G.THREAT_CATALOG.find(t => t.id === 'void_sovereign'), stage: 'dormant', status: 'dormant', awakenTurn: g.turn - 4, progress: 0, required: 240, contributions: {}, coalition: [] };
  g.galaxy.threatSystem.selected = [threat];
  threat.awakenTurn = g.turn - 4;
  threat.stage = 'dormant';
  const before = { credits: p.civ.resources.credits, alloys: p.civ.resources.alloys, aiCredits: empire.credits, factionCredits: g.factions.choir.aiCiv.credits, neutralTrade: neutral.tradePotential };
  G.ensure(g).aiEmpires.lastSimulatedTurn = 0;
  G.tick(g, { log: E.log, fx: E.fx });
  assert.equal(threat.stage, 'active');
  assert.ok(p.civ.resources.credits < before.credits || p.civ.resources.alloys < before.alloys);
  assert.ok(g.factions.choir.aiCiv.credits < before.factionCredits);
  assert.ok(neutral.tradePotential < before.neutralTrade);
});

test('coalition countermeasures consume resources, advance shared progress and defeat a threat', () => {
  const g = E.createGame(5522, [{ name: 'Coalition Captain', class: 'Scientist' }], {});
  G.applyToGame(g, G.generate({ seed: 5522, threatCount: 5 }));
  const p = g.players[0];
  const threat = g.galaxy.threatSystem.selected[0];
  g.log = g.log || []; g.fx = g.fx || [];
  threat.stage = 'active'; threat.status = 'active'; threat.required = 60;
  p.civ.resources.credits = 500; p.civ.resources.alloys = 200; p.civ.resources.crystals = 100; p.research = 100;
  const result = G.contributeThreat(g, p, threat.id, { log: E.log, fx: E.fx });
  assert.equal(result.ok, true);
  assert.equal(result.defeated, true);
  assert.equal(threat.stage, 'defeated');
  assert.ok(p.civ.resources.alloys < 200);
  assert.ok(p.civ.resources.crystals < 100);
  assert.equal(p.research, 100 - G.THREAT_COSTS[threat.id].research + 90); // threat-specific research cost, then coalition reward
  assert.ok(g.galaxy.threatSystem.coalition.members.includes(p.id));
  assert.throws(() => G.contributeThreat(g, p, threat.id), /not currently accepting/);
});

test('threat public state hides dormant locations and exposes escalation, coalition and countermeasure details', () => {
  const g = E.createGame(6633, [], {});
  G.applyToGame(g, G.generate({ seed: 6633, threatCount: 5 }));
  const dormant = G.threatPublic(g).selected[0];
  assert.equal(dormant.status, 'dormant');
  assert.equal(dormant.location, null);
  assert.equal(dormant.revealed, false);
  assert.match(dormant.name, /Unidentified Signal/);
  assert.equal(dormant.cost, null);
  assert.match(dormant.description, /unexplained signature/);
  const target = g.galaxy.threatSystem.selected[0];
  target.stage = 'emerging'; target.status = 'emerging';
  assert.ok(G.threatPublic(g).selected[0].location);
  assert.equal(G.threatPublic(g).selected[0].revealed, true);
});

test('Intel renders threat cards and wires coalition contributions to the server action', () => {
  const js = fs.readFileSync(path.join(root, 'public/play.js'), 'utf8');
  assert.match(js, /GALACTIC THREAT NETWORK/);
  assert.match(js, /data-threat-contribute/);
  assert.match(js, /send\('threatContribute'/);
  assert.match(js, /Forcebound crises impose penalties on every civilization/);
});

test('player action endpoint can contribute once per cycle and rejects a duplicate contribution', () => {
  const g = E.createGame(7744, [{ name: 'Action Captain', class: 'Scientist' }], {});
  G.applyToGame(g, G.generate({ seed: 7744, threatCount: 5 }));
  const p = g.players[0], threat = g.galaxy.threatSystem.selected[0];
  threat.stage = 'active'; threat.status = 'active'; threat.required = 500;
  p.civ.resources.credits = 1000; p.civ.resources.alloys = 500; p.civ.resources.crystals = 300; p.research = 300;
  const result = E.act(g, p, 'threatContribute', { threatId: threat.id });
  assert.equal(result.ok, true);
  assert.throws(() => E.act(g, p, 'threatContribute', { threatId: threat.id }), /already contributed to this crisis this cycle/);
});

test('regional Machine and Shattered threats disrupt only colonies near their revealed locations', () => {
  const g = E.createGame(8855, [{ name: 'Frontier Keeper', class: 'Technician' }], {});
  G.applyToGame(g, G.generate({ seed: 8855, threatCount: 10 }));
  const p = g.players[0];
  p.civ.resources.credits = 1000; p.research = 100;
  const colony = { id: 'threat-test-colony', name: 'Frontier Haven', q: 0, r: 0, kind: 'terran', pop: 3, hp: 100, maxHp: 100, ownerPid: p.id, buildings: [], growth: 0, capital: true };
  g.colonies.push(colony);
  const machine = { ...G.THREAT_CATALOG.find(t => t.id === 'machine_ascendancy'), stage: 'active', status: 'active', awakenTurn: 1, progress: 0, required: 255, contributions: {}, coalition: [], location: { q: 0, r: 0, systemName: 'Frontier Haven' } };
  const shattered = { ...G.THREAT_CATALOG.find(t => t.id === 'shattered_ones'), stage: 'active', status: 'active', awakenTurn: 1, progress: 0, required: 270, contributions: {}, coalition: [], location: { q: 0, r: 0, systemName: 'Frontier Haven' } };
  g.galaxy.threatSystem.selected = [machine, shattered];
  g.turn = 5; g.galaxy.aiEmpires.lastSimulatedTurn = 0;
  const credits = p.civ.resources.credits, hp = colony.hp, research = p.research;
  G.tick(g, { log: E.log, fx: E.fx });
  assert.ok(p.civ.resources.credits < credits);
  assert.ok(colony.hp < hp);
  assert.ok(p.research < research + 20);
});
