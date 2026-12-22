'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine');

test('12.8.3 founding explicitly targets the Settler Convoy even when flagship remains active', () => {
  const g = E.createGame(128303, []);
  const p = E.addPlayer(g, 'Founding Captain', 'Vanguard', {});
  const settler = g.fleets.find(x => x.playerId === p.id && x.unitDesign === 'settler');
  const flagship = g.fleets.find(x => x.id === p.fleetId);
  assert.ok(settler && flagship);
  const site = Object.values(g.tiles).find(t => t.t === 'system' && t.buildable !== false &&
    !g.colonies.some(c => c.q === t.q && c.r === t.r) &&
    !g.strongholds.some(c => c.q === t.q && c.r === t.r));
  assert.ok(site, 'seed must include a viable system');
  settler.q = site.q; settler.r = site.r; settler.ap = 1;
  p.activeFleetId = flagship.id; // reproduce stale focus: flagship is active, convoy is the founding unit
  E.act(g, p, 'colonize', { unitId: settler.id });
  const city = g.colonies.find(c => c.ownerPid === p.id && c.q === site.q && c.r === site.r);
  assert.ok(city, 'city must be created at the convoy location');
  assert.equal(city.capital, true);
  assert.equal(g.fleets.some(x => x.id === settler.id), false, 'consumed convoy must be removed from authoritative fleet state');
  assert.ok(g.fleets.some(x => x.id === flagship.id), 'flagship remains in the fleet');
  assert.equal(p.activeFleetId, flagship.id, 'selection returns to the surviving flagship');
});

test('12.8.3 founding without an explicitly selected convoy cannot accidentally consume the flagship', () => {
  const g = E.createGame(128304, []);
  const p = E.addPlayer(g, 'Safe Captain', 'Vanguard', {});
  const flagship = g.fleets.find(x => x.id === p.fleetId);
  const settler = g.fleets.find(x => x.playerId === p.id && x.unitDesign === 'settler');
  p.activeFleetId = flagship.id;
  assert.throws(() => E.act(g, p, 'colonize', {}), /Settler Convoy/);
  assert.ok(g.fleets.some(x => x.id === settler.id));
  assert.ok(g.fleets.some(x => x.id === flagship.id));
  assert.equal(g.colonies.filter(c => c.ownerPid === p.id).length, 0);
});

test('12.8.3 player founding controls send the selected convoy ID and explain that it is consumed', () => {
  const js = fs.readFileSync(path.join(__dirname, '../public/play.js'), 'utf8');
  assert.match(js, /send\('colonize',\s*\{\s*unitId:\s*fleet\.id\s*\}\)/);
  assert.match(js, /convoy disappears/i);
});

test('12.8.4 only a selected Settler Convoy is offered FOUND CITY in the command panel', () => {
  const js = fs.readFileSync(path.join(__dirname, '../public/play.js'), 'utf8');
  assert.match(js, /fleet\.unitDesign === 'settler' \? \[\['colonize'/);
  assert.doesNotMatch(js, /\['colonize',\s*'⌂ FOUND CITY',[\s\S]{0,260}Select your Settler Convoy in UNIT COMMAND first/);
});
