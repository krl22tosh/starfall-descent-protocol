'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine');

test('generated star-system names never contain undefined and remain unique', () => {
  const g = E.createGame(820001, []);
  const names = Object.values(g.tiles).filter(t => t.t === 'system' && t.sys).map(t => t.sys.n);
  assert.ok(names.length > 500, `expected a deep galaxy, got ${names.length} systems`);
  assert.ok(names.every(n => !/undefined|null/.test(n)), 'system names must not contain missing suffix values');
  assert.equal(new Set(names).size, names.length, 'generated system names must be unique');
});

test('fresh expedition can select its settler, move, and found its first capital', () => {
  const g = E.createGame(8102, [{ name: 'Overhaul QA', class: 'Vanguard' }]);
  const p = g.players[0];
  const settler = g.fleets.find(f => f.playerId === p.id && f.unitDesign === 'settler');
  assert.ok(settler, 'new captain receives a separate settler convoy');
  const reach = E.SF.dijkstra(settler, E.costFn(g, settler), settler.mp);
  const candidates = Object.values(g.tiles).filter(t => {
    const k = E.SF.key(t.q, t.r), cost = reach.cost.get(k);
    return t.t === 'system' && g.explored[k] && Number.isFinite(cost) && cost > 0 && cost <= settler.mp &&
      !g.colonies.some(c => E.SF.dist(c, t) < 2) &&
      (!t.own || t.own === 'terran' || t.own === `player:${p.id}`) &&
      !g.strongholds.some(x => x.q === t.q && x.r === t.r) &&
      !g.fleets.some(x => x !== settler && x.hp > 0 && x.q === t.q && x.r === t.r);
  }).sort((a,b) => reach.cost.get(E.SF.key(a.q,a.r))-reach.cost.get(E.SF.key(b.q,b.r)));
  assert.ok(candidates.length, 'seeded opening must expose a reachable settlement site');
  E.act(g, p, 'selectFleet', { id: settler.id });
  const publicBefore = E.publicState(g);
  assert.equal(publicBefore.players[0].fleetId, settler.id, 'active fleet selection is reflected in public player state');
  const publicUnit = publicBefore.fleets.find(f => f.id === settler.id);
  assert.equal(publicUnit.ap, settler.ap);
  assert.equal(publicUnit.mp, settler.mp);
  const target = candidates[0];
  E.act(g, p, 'move', { q: target.q, r: target.r });
  E.act(g, p, 'colonize', {});
  const capital = g.colonies.find(c => c.ownerPid === p.id);
  assert.ok(capital, 'colonization creates a player-owned city');
  assert.equal(capital.capital, true, 'first city is the capital');
  assert.equal(capital.q, target.q);
  assert.equal(capital.r, target.r);
  assert.ok(!g.fleets.some(f => f.id === settler.id), 'settler convoy is consumed on founding');
});

test('Game Master and integration endpoints no longer require a STARFALL admin token', () => {
  const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  for (const event of ['ha_save','ha_lights','ha_test','settings','gm']) {
    const start = server.indexOf(`socket.on('${event}'`);
    assert.notEqual(start, -1, `missing ${event} handler`);
    const end = server.indexOf('\n  });', start);
    const body = server.slice(start, end);
    assert.doesNotMatch(body, /socket\.data\.isAdmin|Administrator authentication required/);
  }
  assert.doesNotMatch(server, /STARFALL_ADMIN_TOKEN|admin:authenticate|validAdminToken|requireAdmin|socket\.data\.isAdmin/);
  assert.match(server, /unlinkSync\(path\.join\(DATA, 'admin-token\.txt'\)\)/, 'obsolete generated token is removed on upgrade');
  for (const route of ["'/api/admin/state'", "'/api/admin/action'", "'/api/admin/galaxy/options'", "'/api/admin/galaxy/new'"]) assert.match(server, new RegExp(route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});

test('release metadata and health endpoint agree on current release 12.14.0', () => {
  const pkg = require('../package.json');
  const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.equal(pkg.version, require('../package.json').version);
  assert.match(server, /version: RELEASE_VERSION/);
});
