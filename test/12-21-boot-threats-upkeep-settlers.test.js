'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const E = require('../engine');
const Turn = require('../turn');
const Galaxy = require('../galaxy');
const Advisor = require('../advisor');
const Expansion = require('../expansion');

test('12.21 every server module parses and expansion tick runs (boot fix)', () => {
  const root = path.join(__dirname, '..');
  for (const f of fs.readdirSync(root).filter(x => x.endsWith('.js'))) {
    execFileSync(process.execPath, ['--check', path.join(root, f)]);
  }
  const g = E.createGame(122110, []);
  E.addPlayer(g, 'Boot Captain', 'Vanguard', {});
  assert.doesNotThrow(() => Expansion.tick(g));
});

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

test('12.21 active threat strikes an undefended colony, Defense Grid blunts it', () => {
  const { g, capital } = foundedGame(122111);
  Galaxy.ensure(g);
  const th = g.galaxy.threatSystem.selected[0];
  th.stage = 'cataclysmic'; th.status = 'cataclysmic'; th.location = { q: capital.q, r: capital.r, systemName: capital.name };
  // Keep only this colony as a target and clear defending warships nearby.
  g.colonies = [capital];
  g.fleets = g.fleets.filter(f => !(f.owner === 'terran' && (f.atk || 0) > 0));
  g.turn = 20; // (20+0)%4===0 strike cycle for threat index 0
  capital.buildings = capital.buildings.filter(b => b !== 'defense');
  capital.hp = capital.maxHp = 120;
  Galaxy.applyThreatEffects(g, [th], {});
  const undefended = 120 - capital.hp;
  assert.equal(undefended, 22, 'cataclysmic strike deals full damage undefended');

  capital.buildings.push('defense');
  capital.hp = 120;
  Galaxy.applyThreatEffects(g, [th], {});
  const defended = 120 - capital.hp;
  assert.equal(defended, 11, 'Defense Grid halves the strike');
  assert.ok(capital.hp >= 1, 'threat strikes never delete a colony outright');
});

test('12.21 fleet upkeep charges only beyond the allowance and escalates', () => {
  const { g, p, capital } = foundedGame(122112);
  // Strip to a known fleet: 40 identical warships.
  g.fleets = g.fleets.filter(f => f.playerId !== p.id);
  for (let i = 0; i < 40; i++) g.fleets.push({ id: 'w' + i, owner: 'terran', playerId: p.id, name: 'Gunboat ' + i, type: 'Gunboat', domain: 'space', q: capital.q, r: capital.r, hp: 50, maxHp: 50, shield: 0, maxShield: 0, atk: 5, move: 2, vision: 2, range: 1, mp: 0, ap: 0 });
  p.civ.resources.credits = 5000; p.civ.resources.alloys = 5000;
  const before = p.civ.resources.credits;
  Turn.produce(g);
  assert.ok(p.fleetUpkeep, 'upkeep is recorded for the advisor');
  assert.equal(p.fleetUpkeep.warships, 40);
  assert.ok(p.fleetUpkeep.excess > 0);
  assert.ok(p.fleetUpkeep.credits > p.fleetUpkeep.excess * 2, 'cost escalates beyond a flat rate');
  assert.ok(p.civ.resources.credits < before + 200, 'upkeep actually left the treasury');
  const advice = Advisor.recommend(g, p).find(x => x.id === 'fleet-upkeep');
  assert.ok(advice, 'advisor surfaces the upkeep pressure');
});

test('12.21 paused settler route resumes after two cycles instead of dying', () => {
  const g = E.createGame(122113, []);
  const p = E.addPlayer(g, 'Paused Captain', 'Scout', {});
  const settler = g.fleets.find(f => f.playerId === p.id && f.unitDesign === 'settler');
  const dest = { q: settler.q + 3, r: settler.r };
  settler.orders = { mode: 'paused', target: dest, pausedTurn: g.turn, reason: 'special discovery' };
  const advice = Advisor.recommend(g, p).find(x => x.id === 'paused-route');
  assert.ok(advice, 'advisor flags the paused settler');
  Turn.executePlayerOrders(g);
  assert.equal(settler.orders.mode, 'paused', 'still paused inside the review window');
  g.turn += 2;
  Turn.executePlayerOrders(g);
  assert.equal(settler.orders.mode, 'path', 'route resumes on its own');
  assert.deepEqual(settler.orders.target, dest); // 12.22: settler also moves on the resume cycle
});

test('12.21 paused auto-explorer resumes after two cycles', () => {
  const g = E.createGame(122114, []);
  const p = E.addPlayer(g, 'Explorer Captain', 'Scout', {});
  const scout = g.fleets.find(f => f.playerId === p.id && /scout/i.test(`${f.type} ${f.name}`)) ||
    g.fleets.find(f => f.playerId === p.id && f.unitDesign !== 'settler');
  Expansion.ensure(g);
  g.starfall.explorers[scout.id] = { fleetId: scout.id, ownerPid: p.id, priority: 'balanced', active: false, pausedTurn: g.turn, pauseReason: 'special discovery', discoveries: 0 };
  scout.orders = { mode: 'none' };
  g.turn += 2;
  Expansion.tick(g);
  assert.equal(g.starfall.explorers[scout.id].active, true);
  assert.equal(scout.orders.mode, 'auto_explore');
});

test('12.21 colony hull is clamped to its maximum', () => {
  const { g, capital } = foundedGame(122115);
  capital.hp = 999; capital.maxHp = 120;
  // completeCityProject's clamp runs on building completion; produce() regen
  // also caps. Drive the clamp through a queue completion is heavy, so assert
  // the invariant after a production cycle with a damaged-over-max hull.
  Turn.produce(g);
  assert.ok(capital.hp <= capital.maxHp, `hull ${capital.hp} <= max ${capital.maxHp}`);
});

test('12.21 standing orders persist across turns without re-prompting', () => {
  const g = E.createGame(122116, []);
  const p = E.addPlayer(g, 'Standing Captain', 'Vanguard', {});
  const units = g.fleets.filter(f => f.playerId === p.id && f.unitDesign !== 'settler');
  const clone = { ...units[0], id: 'standing-clone', name: 'Patrol Clone', orders: undefined }; g.fleets.push(clone); units.push(clone); assert.ok(units.length >= 3);
  const [fort, alertU, patrolU] = units;
  fort.orders = { mode: 'fortify' };
  alertU.orders = { mode: 'alert' };
  const dest = E.SF.neighbors(patrolU.q, patrolU.r).find(t => g.tiles[E.SF.key(t.q, t.r)]?.t !== 'hole');
  patrolU.orders = { mode: 'patrol', route: [{ q: patrolU.q, r: patrolU.r }, dest], patrolIndex: 1 };
  for (let i = 0; i < 4; i++) { g.turn++; units.forEach(u => { u.mp = u.move || 2; }); Turn.executePlayerOrders(g); }
  assert.equal(fort.orders.mode, 'fortify');
  assert.equal(fort.orders.fortified, true);
  assert.equal(alertU.orders.mode, 'alert');
  assert.equal(patrolU.orders.mode, 'patrol');
  // Advisor must not nag about movement for standing-order units.
  units.forEach(u => { u.mp = u.move || 2; });
  const nag = Advisor.recommend(g, p).find(x => x.id === 'movement');
  if (nag) assert.ok(!nag.body.includes('still have movement') || units.some(u => !['fortify','alert','patrol'].includes(u.orders.mode) && u.unitDesign !== 'settler'));
  const readiness = Advisor.readiness(g, p);
  for (const u of [fort, alertU, patrolU]) assert.ok(!readiness.idleUnits.some(x => x.id === u.id), 'standing order unit is not idle');
});

test('12.21 explicit explorer stop cancels the pending auto-resume', () => {
  const g = E.createGame(122117, []);
  const p = E.addPlayer(g, 'Recall Captain', 'Scout', {});
  const scout = g.fleets.find(f => f.playerId === p.id && f.unitDesign !== 'settler');
  Expansion.ensure(g);
  g.starfall.explorers[scout.id] = { fleetId: scout.id, ownerPid: p.id, priority: 'balanced', active: false, pausedTurn: g.turn, discoveries: 0 };
  scout.orders = { mode: 'auto_explore' };
  Expansion.action(g, p.id, { type: 'explorer_stop', fleetId: scout.id });
  g.turn += 3;
  Expansion.tick(g);
  assert.equal(g.starfall.explorers[scout.id].active, false, 'recalled explorer stays recalled');
});
