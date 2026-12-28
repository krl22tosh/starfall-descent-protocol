'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine');

test('12.17 captain attacks use the explicitly selected flagship even when another unit is active', () => {
  const g = E.createGame(1217001, [{ name: 'Captain', class: 'Vanguard' }]);
  const p = g.players[0];
  const flagship = g.fleets.find(f => f.id === p.fleetId && f.design === 'captain_ship');
  assert.ok(flagship, 'starting captain ship exists');
  const settler = g.fleets.find(f => f.playerId === p.id && f.unitDesign === 'settler');
  assert.ok(settler, 'starting settler convoy exists');
  const target = { id: 'test-hostile', owner: 'choir', type: 'raider', name: 'Test Hostile', q: flagship.q + 1, r: flagship.r, hp: 60, maxHp: 60, shield: 0, maxShield: 0, atk: 1, range: 1, ev: 0 };
  g.fleets.push(target);
  p.activeFleetId = settler.id; // Reproduce stale active selection from the player client.
  E.computeVisible(g);
  const ap = flagship.ap;
  assert.doesNotThrow(() => E.act(g, p, 'attack', { kind: 'fleet', id: target.id, unitId: flagship.id }));
  assert.equal(flagship.ap, ap - 1, 'the captain ship spends the action point');
  assert.equal(flagship.ap, ap - 1, 'the attack action is consumed by the flagship');
});

test('12.17 a completed research project automatically starts the next available technology', () => {
  const g = E.createGame(1217002, [{ name: 'Scientist', class: 'Technician' }]);
  const p = g.players[0];
  p.researching = 'beam';
  p.research = E.techCost(g, 'beam');
  E.checkTech(g, p.id);
  assert.ok(p.techs.includes('beam'), 'the selected project completes');
  assert.ok(p.researching, 'the science council immediately begins another project');
  assert.notEqual(p.researching, 'beam');
  assert.ok(E.techAvailable(g, p.researching, p.id), 'the next project is currently available');
});

test('12.17 unknown-health contacts render as contacts and remain targetable, not as destroyed wrecks', () => {
  const phone = fs.readFileSync(path.join(__dirname, '..', 'public/play.js'), 'utf8');
  const tv = fs.readFileSync(path.join(__dirname, '..', 'public/tv.js'), 'utf8');
  assert.match(phone, /\(f\.hp == null \|\| f\.hp > 0\)/);
  assert.match(phone, /f\.hp != null && Number\.isFinite\(Number\(f\.hp\)\) && f\.hp <= 0/);
  assert.match(tv, /f\.hp != null && Number\.isFinite\(Number\(f\.hp\)\) && f\.hp <= 0/);
  // 12.33.0 Phase 5: unknown health handled by shared banner (hpPct null
  // renders grey, never a wreck) on both TV and phone.
  const ART = require('../public/art');
  const b = ART.unitBanner({ owner: 'unknown', hp: null, maxHp: null }, ART.unitArt({ owner: 'unknown' }));
  assert.equal(b.hpPct, null, 'unknown health stays unknown in banner');
  assert.match(phone, /ART\.drawUnitBanner\(g/, 'phone banner');
  assert.match(tv, /ART\.drawUnitBanner\(ctx/, 'TV banner');
});

test('12.17 player attack UI always includes the active fleet ID', () => {
  const phone = fs.readFileSync(path.join(__dirname, '..', 'public/play.js'), 'utf8');
  assert.match(phone, /send\('attack', \{ kind: f\.kind, id: f\.id, unitId: fleet\.id \}\)/);
  assert.match(phone, /send\('attack', \{ kind: b\.dataset\.kind, id: b\.dataset\.id, unitId: fleet\.id \}\)/);
});
