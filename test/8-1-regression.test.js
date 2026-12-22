'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine');

test('8.1 player fleet action and movement points are present in public state', () => {
  const g = E.createGame(810001, [{ name: 'Regression Captain', class: 'Vanguard' }]);
  const p = g.players[0];
  const own = g.fleets.filter(f => f.owner === 'terran' && f.playerId === p.id);
  assert.ok(own.length >= 2, 'opening expedition should include flagship and settler convoy');
  for (const f of own) {
    const pub = E.publicState(g).fleets.find(x => x.id === f.id);
    assert.ok(pub, `owned fleet ${f.id} should be visible`);
    assert.equal(pub.ap, f.ap, 'AP must not be stripped from owned units');
    assert.equal(pub.mp, f.mp, 'MP must not be stripped from owned units');
    assert.ok(Number.isFinite(pub.ap) && Number.isFinite(pub.mp));
  }
});

test('Empire and Intel screens render on demand without rebuilding them during map updates', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'play.js'), 'utf8');
  assert.match(js, /if \(tab === 'log' && S && me\)/);
  assert.match(js, /renderGalacticIntel\(\)/);
  assert.match(js, /renderLog\(\)/);
  assert.match(js, /if \(lastTab === 'empire'\).*renderResearchPanel\(\).*renderEmpire\(\)/);
  assert.match(js, /if \(lastTab === 'log'\)/);
  assert.match(js, /panel\.classList\.toggle\('empire-active', active\)/);
  assert.match(js, /empireResearchPanel/);
});
