'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const Turn = require('../turn');
const Galaxy = require('../galaxy');
const Galactic = require('../galactic');
const Advisor = require('../advisor');

test('12.20 galactic threats stay dormant through the opening cycles', () => {
  const g = E.createGame(122010, []);
  const threats = Galaxy.ensure(g).threatSystem.selected;
  assert.ok(threats.length > 0);
  // First threat emerges cycle 9 and only turns active cycle 12, so a new
  // captain gets roughly ten quiet cycles to found and fortify a colony.
  assert.deepEqual(threats.map(t => t.awakenTurn), threats.map((_, i) => 9 + i * 3));
  assert.ok(threats.every(t => t.stage === 'dormant'));
});

test('12.20 rival settlers survey but do not found before cycle 5', () => {
  const g = E.createGame(122011, []);
  E.addPlayer(g, 'Grace Captain', 'Vanguard', {});
  const settler = g.fleets.find(f => f.owner === 'choir' && f.unitDesign === 'settler');
  assert.ok(settler, 'rival expedition should start with a settler');
  const site = Object.values(g.tiles).find(t => t.t === 'system' &&
    !g.colonies.some(c => c.q === t.q && c.r === t.r) &&
    !g.strongholds.some(s => s.q === t.q && s.r === t.r) &&
    (!t.own || t.own === 'choir'));
  assert.ok(site);
  settler.q = site.q; settler.r = site.r;
  g.turn = 2;
  Turn.produce(g);
  assert.equal(g.colonies.some(c => c.ownerFaction === 'choir'), false,
    'no rival colony during the frontier grace period');
  assert.ok(g.fleets.includes(settler), 'the settler waits at the site instead of vanishing');
  g.turn = 5;
  Turn.produce(g);
  assert.ok(g.colonies.some(c => c.ownerFaction === 'choir'),
    'rival founding resumes once the grace period ends');
});

test('12.20 first colony is founded defensible, with shipyard and Defense Grid', () => {
  const g = E.createGame(122012, []);
  const p = E.addPlayer(g, 'Fortified Founder', 'Vanguard', {});
  const settler = g.fleets.find(f => f.playerId === p.id && f.unitDesign === 'settler');
  const site = Object.values(g.tiles).find(t => t.t === 'system' &&
    !g.colonies.some(c => c.q === t.q && c.r === t.r) &&
    !g.strongholds.some(s => s.q === t.q && s.r === t.r));
  assert.ok(settler && site);
  settler.q = site.q; settler.r = site.r; settler.ap = 1;
  E.act(g, p, 'colonize', { unitId: settler.id });
  const capital = g.colonies.find(c => c.ownerPid === p.id);
  assert.ok(capital && capital.capital);
  assert.ok(capital.buildings.includes('shipyard'));
  assert.ok(capital.buildings.includes('defense'),
    'a new captain should be happy their civilization can defend itself');
});

test('12.20 advisor names the first-colony cost, affordability and nearest site', () => {
  const g = E.createGame(122013, []);
  const p = E.addPlayer(g, 'Guided Captain', 'Scout', {});
  const advice = Advisor.recommend(g, p).find(x => x.id === 'found-home');
  assert.ok(advice);
  assert.match(advice.body, /120 credits, 25 alloys and 5 food/);
  assert.match(advice.body, /Defense Grid/);
  assert.match(advice.body, /You can afford it now/);
  assert.match(advice.body, /Nearest suitable system:/);
  assert.match(advice.body, /first ten cycles/);
});

test('12.20 adaptive director sends no strike probe at a new capital before cycle 11', () => {
  const g = E.createGame(122014, []);
  const p = E.addPlayer(g, 'Probed Captain', 'Vanguard', {});
  const settler = g.fleets.find(f => f.playerId === p.id && f.unitDesign === 'settler');
  const site = Object.values(g.tiles).find(t => t.t === 'system' &&
    !g.colonies.some(c => c.q === t.q && c.r === t.r) &&
    !g.strongholds.some(s => s.q === t.q && s.r === t.r));
  settler.q = site.q; settler.r = site.r; settler.ap = 1;
  E.act(g, p, 'colonize', { unitId: settler.id });
  const capital = g.colonies.find(c => c.ownerPid === p.id && c.capital);
  assert.ok(capital);
  // Make a rival the clear score leader so the director wants to apply pressure.
  for (let i = 0; i < 12; i++) g.fleets.push(E.makeUnit(g, 'choir', 'drone', capital.q + 6, capital.r + i));
  const api = { log: E.log, fx: E.fx, gainXp: E.gainXp, makeUnit: E.makeUnit, makeStronghold: E.makeStronghold, dist: E.SF.dist, key: (q, r) => `${q},${r}`, neighbors: E.SF.neighbors, explore: E.explore, civilizationScore: E.civilizationScore };
  const probes = () => g.log.filter(l => /ADAPTIVE DIRECTOR/.test(l.text)).length;
  g.turn = 8;
  Galactic.tick(g, api);
  assert.equal(probes(), 0, 'no director probe during the grace period');
  g.turn = 12;
  Galactic.tick(g, api);
  assert.ok(probes() >= 1, 'director pressure resumes after the grace period');
});
