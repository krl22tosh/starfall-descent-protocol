'use strict';
/* 12.27.1 — Karl's screenshot: advisor card "Expand scientific capacity"
 * never named the building, cost, where to build, or that he was
 * 11 alloys short of a Research Lab (39 alloys vs 50 cost). Building
 * cards now name building + benefit + exact cost + shortfall/affordability
 * + OPEN COLONIES -> OPEN CITY PLANNER path. */
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const Advisor = require('../advisor');

function gameWith(buildings, resources) {
  const g = {
    colonies: [{ ownerPid: 'karl', name: 'Home', buildings, queue: [{}], pop: 3, q: 0, r: 0 }],
    fleets: [], turn: 20, tiles: {}, galaxy: {}, factions: {},
  };
  const p = { id: 'karl', techs: [], researching: 'x', civ: { resources } };
  return Advisor.recommend(g, p);
}
// Karl's screenshot resources.
const SCREENSHOT = { credits: 503, alloys: 39, crystals: 199, food: 265 };

test('12.27.1 science card names Research Lab, cost, where, and the 11-alloy shortfall', () => {
  const card = gameWith(['shipyard', 'barracks'], SCREENSHOT).find(x => x.id === 'science');
  assert.ok(card, 'science card present when no lab/dataCenter/academy');
  assert.equal(card.title, 'Build a Research Lab');
  assert.match(card.body, /Research Lab/);
  assert.match(card.body, /\+4 research per turn/);
  assert.match(card.body, /costs 50 alloys, 10 crystals and 40 credits/);
  assert.match(card.body, /You need 11 more alloys\./);
  assert.match(card.body, /OPEN COLONIES → OPEN CITY PLANNER/);
  assert.equal(card.tab, 'cities');
});

test('12.27.1 science card says affordable when resources cover the cost', () => {
  const card = gameWith(['shipyard', 'barracks'], { credits: 503, alloys: 50, crystals: 199, food: 265 })
    .find(x => x.id === 'science');
  assert.ok(card);
  assert.match(card.body, /You can afford it now\./);
  assert.doesNotMatch(card.body, /You need/);
});

test('12.27.1 science card absent once a science building exists', () => {
  for (const b of ['lab', 'dataCenter', 'academy']) {
    const cards = gameWith(['shipyard', 'barracks', b], SCREENSHOT);
    assert.ok(!cards.some(x => x.id === 'science'), `no science card with ${b}`);
  }
});

test('12.27.1 shipyard and barracks cards name building, cost, and shortfall too', () => {
  const cards = gameWith([], SCREENSHOT);
  const shipyard = cards.find(x => x.id === 'shipyard');
  assert.equal(shipyard.title, 'Build a Shipyard');
  assert.match(shipyard.body, /costs 60 alloys, 20 crystals and 80 credits/);
  assert.match(shipyard.body, /You need 21 more alloys\./);
  assert.match(shipyard.body, /OPEN CITY PLANNER/);
  const barracks = cards.find(x => x.id === 'barracks');
  assert.equal(barracks.title, 'Build Planetary Barracks');
  assert.match(barracks.body, /costs 45 alloys and 35 credits/);
  assert.match(barracks.body, /You need 6 more alloys\./);
  assert.match(barracks.body, /OPEN CITY PLANNER/);
});

test('12.27.1 advisor building costs cannot drift from engine BUILD', () => {
  for (const [id, advice] of Object.entries(Advisor.BUILDING_ADVICE)) {
    const build = E.BUILD[id];
    assert.ok(build, `engine BUILD has ${id}`);
    assert.equal(advice.name, build.name, `${id} name matches engine`);
    for (const [resource, amount] of Object.entries(advice.cost)) {
      assert.equal(amount, build[resource], `${id} ${resource} cost matches engine`);
    }
    for (const resource of ['alloys', 'crystals', 'credits']) {
      if (build[resource]) assert.equal(advice.cost[resource], build[resource], `${id} ${resource} not omitted`);
    }
  }
});
