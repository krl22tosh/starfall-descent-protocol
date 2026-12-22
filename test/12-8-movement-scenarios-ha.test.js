'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const Galaxy = require('../galaxy');

test('12.8 selected Settler Convoy moves by explicit unit id even when active selection is stale', () => {
  const g = E.createGame(128001, [{ name: 'Convoy Test', class: 'Vanguard' }]);
  const p = g.players[0];
  const flagship = g.fleets.find(x => x.id === p.fleetId);
  const settler = g.fleets.find(x => x.playerId === p.id && x.unitDesign === 'settler');
  assert.ok(flagship && settler);
  // Reproduce the stale-selection condition that could send a move to the wrong unit.
  p.activeFleetId = flagship.id;
  const reach = E.SF.dijkstra(settler, E.costFn(g, settler), settler.mp);
  const destination = [...reach.cost.entries()].find(([k, cost]) => cost > 0 && Number.isFinite(cost) && k !== `${settler.q},${settler.r}`);
  assert.ok(destination, 'settler should have at least one reachable destination');
  const { q, r } = E.SF.parse(destination[0]);
  const before = { q: settler.q, r: settler.r };
  const flagshipBefore = { q: flagship.q, r: flagship.r };
  E.act(g, p, 'move', { unitId: settler.id, q, r });
  assert.notDeepEqual({ q: settler.q, r: settler.r }, before);
  assert.equal(p.activeFleetId, settler.id);
  assert.deepEqual({ q: flagship.q, r: flagship.r }, flagshipBefore);
});

test('12.8 every production unit design accepts a valid move command', () => {
  const g = E.createGame(128002, [{ name: 'Unit Test', class: 'Scout' }]);
  const p = g.players[0];
  const home = Object.values(g.tiles).find(t => t.t === 'system');
  assert.ok(home);
  const ids = Object.keys(E.UNIT_PRODUCTION);
  assert.ok(ids.length >= 35, `expected broad unit roster, got ${ids.length}`);
  for (const id of ids) {
    const unit = E.makePlayerUnit(g, p, { q: home.q, r: home.r, name: 'Test Yard' }, id);
    unit.mp = Math.max(1, unit.move || 1);
    p.activeFleetId = p.fleetId; // stale flagship selection is intentional
    const reach = E.SF.dijkstra(unit, E.costFn(g, unit), unit.mp);
    const destination = [...reach.cost.entries()].find(([k, cost]) => cost > 0 && Number.isFinite(cost) && k !== `${unit.q},${unit.r}`);
    assert.ok(destination, `${id} has no reachable destination in generated test map`);
    const { q, r } = E.SF.parse(destination[0]);
    const before = { q: unit.q, r: unit.r };
    E.act(g, p, 'move', { unitId: unit.id, q, r });
    assert.notDeepEqual({ q: unit.q, r: unit.r }, before, `${id} failed to move`);
    // Remove the test unit so this design-by-design test does not intentionally
    // fill every adjacent hex and create an artificial movement dead-end.
    g.fleets.splice(g.fleets.indexOf(unit), 1);
  }
});

test('12.8 Game Master scenario library contains at least 25 named, described and distinct canonical galaxies', () => {
  assert.ok(Galaxy.MAPS.length >= 25);
  const ids = new Set(Galaxy.MAPS.map(m => m.id));
  const names = new Set(Galaxy.MAPS.map(m => m.name));
  const seeds = new Set(Galaxy.MAPS.map(m => m.canonicalSeed));
  assert.equal(ids.size, Galaxy.MAPS.length);
  assert.equal(names.size, Galaxy.MAPS.length);
  assert.equal(seeds.size, Galaxy.MAPS.length);
  for (const map of Galaxy.MAPS) {
    assert.ok(map.description && map.description.length > 20, `${map.id} needs a useful description`);
    const generated = Galaxy.generate({ mapId: map.id });
    assert.equal(generated.name, map.name);
    assert.equal(generated.seed, map.canonicalSeed);
    assert.equal(generated.config.shape, map.shape);
  }
  assert.ok(new Set(Galaxy.MAPS.map(m => m.shape)).size >= 6, 'scenario catalog should vary galaxy geometry');
});

test('12.8 Home Assistant GM panel is turn-based and can launch a named scenario', () => {
  const fs = require('node:fs');
  const panel = fs.readFileSync(require.resolve('../custom_components/starfall/www/starfall-panel.js'), 'utf8');
  const setup = fs.readFileSync(require.resolve('../custom_components/starfall/__init__.py'), 'utf8');
  const services = fs.readFileSync(require.resolve('../custom_components/starfall/services.yaml'), 'utf8');
  const sensor = fs.readFileSync(require.resolve('../custom_components/starfall/sensor.py'), 'utf8');
  assert.match(panel, /callService\('starfall','new_galaxy'/);
  assert.match(panel, /TURN-BASED/);
  assert.doesNotMatch(panel, /rts_speed|LIVE RTS|Set RTS Speed/);
  assert.match(setup, /SERVICE_NEW_GALAXY/);
  assert.match(services, /new_galaxy:/);
  assert.match(sensor, /scenario_catalog/);
  assert.match(sensor, /turn_based/);
});

test('12.8 all 41 pre-made scenarios generate different playable system layouts', () => {
  const crypto = require('node:crypto');
  const layouts = new Set();
  for (const map of Galaxy.MAPS) {
    const game = E.createGame(map.canonicalSeed, []);
    Galaxy.applyToGame(game, Galaxy.generate({ mapId: map.id }));
    const systems = Object.entries(game.tiles)
      .filter(([, tile]) => tile.t === 'system' && tile.sys?.k !== 'beacon')
      .map(([key]) => key).sort().join('|');
    layouts.add(crypto.createHash('sha1').update(systems).digest('hex'));
  }
  assert.equal(layouts.size, 41, 'each named scenario must produce a different playable system layout');
});
