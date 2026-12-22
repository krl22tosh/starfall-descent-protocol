'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const Admin = require('../admin');

test('admin map includes the full generated galaxy, not only explored tiles', () => {
  const g = E.createGame(550001, [{ name: 'Map Admin', class: 'Scout' }]);
  const map = Admin.mapTiles(g);
  assert.equal(Object.keys(map).length, Object.keys(g.tiles).length);
  assert.ok(map['0,0']);
  assert.equal(map['0,0'].t, g.tiles['0,0'].t);
});

test('admin roster exposes management stats without player authentication tokens', () => {
  const g = E.createGame(550002, [{ name: 'Roster One', class: 'Vanguard' }]);
  const [row] = Admin.roster(g);
  assert.equal(row.name, 'Roster One');
  assert.equal(row.level, 1);
  assert.ok(row.fleets >= 1);
  assert.equal(Object.hasOwn(row, 'token'), false);
});

test('deleting a player removes their fleets and links, neutralizes colonies, and clears diplomacy', () => {
  const g = E.createGame(550003, [
    { name: 'Remove Me', class: 'Technician' },
    { name: 'Keep Me', class: 'Medic' }
  ]);
  const [removed, retained] = g.players;
  // New campaigns start expeditionary; add a settled colony to exercise deletion cleanup.
  const ownedColony = { id: 'test-home', name: 'Test Home', q: 4, r: 8, ownerPid: removed.id, capital: true, buildings: [] };
  g.colonies.push(ownedColony);
  g.beacons = [{ id: 'b1', ownerPid: removed.id }, { id: 'b2', ownerPid: retained.id }];
  g.tradeRoutes = [{ ownerPid: removed.id }, { ownerPid: retained.id }];
  g.playerDiplomacy = { [`${removed.id}|${retained.id}`]: { status: 'war' } };
  g.accuse = { [removed.id]: retained.id, [retained.id]: removed.id };
  g.traitor = { pid: removed.id };
  g.galactic = { convoys: [{ ownerPid: removed.id }, { ownerPid: retained.id }], expeditions: [], contracts: [] };
  const removedFleetIds = g.fleets.filter(f => f.owner === 'terran' && f.playerId === removed.id).map(f => f.id);

  const result = Admin.removePlayer(g, removed.id, E);
  assert.equal(result.id, removed.id);
  assert.equal(g.players.some(p => p.id === removed.id), false);
  assert.equal(g.players.some(p => p.id === retained.id), true);
  assert.equal(g.fleets.some(f => removedFleetIds.includes(f.id)), false);
  assert.equal(ownedColony.ownerPid, null);
  assert.equal(ownedColony.capital, false);
  assert.deepEqual(g.beacons.map(b => b.id), ['b2']);
  assert.equal(g.tradeRoutes.length, 1);
  assert.equal(Object.keys(g.playerDiplomacy).length, 0);
  assert.deepEqual(Object.keys(g.accuse), []);
  assert.equal(g.traitor, null);
  assert.equal(g.galactic.convoys.length, 1);
  assert.equal(Admin.removePlayer(g, 'missing-player', E), null);
});

test('admin map feed includes hidden hostile fleets and all strongholds for the GM view', () => {
  const g = E.createGame(550004, [{ name: 'Overseer', class: 'Scout' }]);
  const allLiveFleets = g.fleets.filter(f => f.hp > 0);
  assert.equal(Admin.fleets(g).length, allLiveFleets.length);
  assert.equal(Admin.strongholds(g).length, g.strongholds.length);
  assert.ok(Admin.fleets(g).some(f => f.owner !== 'terran'));
});
