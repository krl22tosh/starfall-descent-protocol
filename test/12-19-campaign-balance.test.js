'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const Directives = require('../directives');

test('12.19 directive windows give players more time and prevent stretch-cache doubling', () => {
  assert.deepEqual(Directives.EXPIRY, [5, 8, 11]);
  assert.deepEqual(Directives.CACHES_FOR_TIER, [0, 1, 1]);
  assert.equal(Directives.SHIELD_MAX, 2);
});

test('12.19 streak reward multiplier is capped at a smaller, controlled bonus', () => {
  const g = E.createGame(121901, [{ name: 'Pathfinder', class: 'Scout' }]);
  const p = g.players[0];
  p.dir = { streak: 99, slots: [], caches: 0 };
  const state = Directives.view(g, p);
  assert.equal(state.multiplier, 1.5);
});

test('12.19 class-aware directive generation keeps three live objectives', () => {
  const g = E.createGame(121902, [{ name: 'Pathfinder', class: 'Scout' }]);
  const p = g.players[0];
  Directives.refill(g, p);
  const state = Directives.view(g, p);
  assert.equal(state.list.length, 3);
  assert.ok(state.list.every(x => !x.empty));
  assert.ok(state.list.every((x, i) => x.expiresIn >= [5, 8, 11][i]));
});
