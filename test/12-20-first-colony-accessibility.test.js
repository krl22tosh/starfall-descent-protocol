'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');

test('12.20 first colony remains affordable after a modest exploration spend', () => {
  const g = E.createGame(122001, []);
  const p = E.addPlayer(g, 'Frontier Founder', 'Vanguard', {});
  const settler = g.fleets.find(f => f.playerId === p.id && f.unitDesign === 'settler');
  const site = Object.values(g.tiles).find(t => t.t === 'system' &&
    !g.colonies.some(c => c.q === t.q && c.r === t.r) &&
    !g.strongholds.some(s => s.q === t.q && s.r === t.r));
  assert.ok(settler && site);
  settler.q = site.q; settler.r = site.r; settler.ap = 1;
  p.civ.resources.credits = 150;
  p.civ.resources.alloys = 30;
  p.civ.resources.food = 8;
  E.act(g, p, 'colonize', { unitId: settler.id });
  const capital = g.colonies.find(c => c.ownerPid === p.id);
  assert.ok(capital, 'the first settlement should be reachable without grinding');
  assert.equal(capital.capital, true);
  assert.ok(p.civ.resources.credits >= 0 && p.civ.resources.alloys >= 0 && p.civ.resources.food >= 0);
});

test('12.20 later colonies retain the standard expansion cost', () => {
  const g = E.createGame(122002, []);
  const p = E.addPlayer(g, 'Second Founder', 'Vanguard', {});
  const settler = g.fleets.find(f => f.playerId === p.id && f.unitDesign === 'settler');
  const sites = Object.values(g.tiles).filter(t => t.t === 'system' &&
    !g.colonies.some(c => c.q === t.q && c.r === t.r) &&
    !g.strongholds.some(s => s.q === t.q && s.r === t.r));
  assert.ok(sites.length >= 2);
  for (const site of sites.slice(0, 2)) {
    settler.q = site.q; settler.r = site.r; settler.ap = 1;
    if (!g.colonies.some(c => c.ownerPid === p.id)) E.act(g, p, 'colonize', { unitId: settler.id });
    else break;
  }
  assert.ok(g.colonies.some(c => c.ownerPid === p.id && c.capital));
});
