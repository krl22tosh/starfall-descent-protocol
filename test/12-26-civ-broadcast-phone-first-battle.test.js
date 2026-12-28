'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine');
const Turn = require('../turn');
const Galactic = require('../galactic');
const Advisor = require('../advisor');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const dist = (a, b) => Math.max(Math.abs(a.q-b.q), Math.abs(a.r-b.r), Math.abs((a.q+a.r)-(b.q+b.r)));
const api = () => ({ log: E.log, fx: E.fx, gainXp: E.gainXp, makeUnit: E.makeUnit, makeStronghold: E.makeStronghold, dist, key: E.SF.key, neighbors: E.SF.neighbors, explore: E.explore, civilizationScore: E.civilizationScore });

function foundedGame(seed = 122601) {
  const g = E.createGame(seed, []);
  const p = E.addPlayer(g, 'First Battle Captain', 'Vanguard', {});
  const settler = g.fleets.find(f => f.playerId === p.id && f.unitDesign === 'settler');
  const site = Object.values(g.tiles).filter(t => t.t === 'system').sort((a,b)=>dist(settler,a)-dist(settler,b))[0];
  const cap = { id: 'cap1226', name: site.sys.n, q: site.q, r: site.r, kind: site.sys.k, pop: 2, hp: 120, maxHp: 120,
    buildings: ['shipyard','defense'], wonders: [], growth: 0, capital: true, ownerPid: p.id, founder: p.name, queue: [], specialty: 'industrial', tier: 1 };
  g.colonies.push(cap);
  g.fleets = g.fleets.filter(f => f !== settler);
  return { g, p, cap };
}

test('12.26 first battle is telegraphed, warps in at territory edge, advisor offers ENGAGE', () => {
  const { g, p, cap } = foundedGame();
  g.turn = 6;
  Galactic.tick(g, api());
  const inc = (g.galactic.incoming || []).find(i => i.kind === 'first-battle');
  assert.ok(inc, 'sensor warning scheduled the first battle');
  assert.equal(inc.arriveTurn, 8);
  assert.ok(dist(inc, cap) >= 4, `warp-in point is at territory edge, not adjacent (dist=${dist(inc, cap)})`);
  assert.ok(g.log.some(l => /SENSORS: Raider signatures/.test(l.text)), 'sensor warning logged');
  const warn = Advisor.recommend(g, p).find(a => a.id === 'inbound-warning');
  assert.ok(warn && /2 cycles/.test(warn.body), 'advisor countdown card present');
  assert.equal(g.fleets.filter(f => f.firstBattle).length, 0, 'nothing spawned during warning');

  g.turn = 8;
  Galactic.tick(g, api());
  const raiders = g.fleets.filter(f => f.firstBattle && f.hp > 0);
  assert.equal(raiders.length, 2, 'two raiders warped in');
  for (const r of raiders) assert.ok(dist(r, cap) >= 3, `raider not adjacent to capital (dist=${dist(r, cap)})`);
  assert.ok(raiders.every(r => r.maxHp <= 20 && r.atk <= 5), 'raiders are weak: Defense Grid + one warship wins');

  // They fly in, they do not pop away.
  const before = Math.min(...raiders.map(r => dist(r, cap)));
  g.turn = 9; Galactic.tick(g, api());
  assert.ok(Math.min(...raiders.map(r => dist(r, cap))) < before, 'raiders approach the capital');

  const card = Advisor.recommend(g, p).find(a => a.id === 'threat');
  assert.ok(card, 'contact advisor card present');
  assert.equal(card.action, 'engage');
  assert.ok(card.targetId && card.unitId, 'one-tap ENGAGE card carries ship + target');
});

test('12.26 ENGAGE kills a first-battle raider through real resolution', () => {
  const { g, p, cap } = foundedGame(122602);
  p.stats.agi = 20;
  g.turn = 6; Galactic.tick(g, api());
  g.turn = 8; Galactic.tick(g, api());
  const raider = g.fleets.find(f => f.firstBattle && f.hp > 0);
  const ship = g.fleets.find(f => f.playerId === p.id && (f.atk || 0) > 0 && f.unitDesign !== 'settler');
  assert.ok(raider && ship);
  // Stage the warship beside the raider, as a captain responding to the warning would.
  const spot = E.SF.neighbors(raider.q, raider.r).find(t => g.tiles[E.SF.key(t.q, t.r)] && !g.fleets.some(f => f.hp > 0 && f.q === t.q && f.r === t.r));
  ship.q = spot.q; ship.r = spot.r; ship.range = Math.max(1, ship.range || 1); ship.ap = 2; ship.mp = ship.move;
  E.explore(g, raider.q, raider.r, 3); E.computeVisible(g);
  E.act(g, p, 'unitOrder', { id: ship.id, order: 'engage', targetId: raider.id });
  const hp0 = raider.hp;
  g.resolving = true;
  Turn.resolveTurn(g, null, { enemies: true, world: true, narr: false });
  g.resolving = false;
  assert.ok(raider.hp < hp0, `raider took ENGAGE damage during resolution (${hp0} -> ${raider.hp})`);
  assert.ok(cap.hp >= 100, `capital survives the first battle (hp=${cap.hp})`);
});

test('12.26 director probe never spawns adjacent to a capital', () => {
  const src = read('galactic.js');
  assert.match(src, /scheduleIncoming\('probe'/, 'director schedules a telegraphed probe');
  assert.doesNotMatch(src, /target\.q\+1,r:target\.r/, 'no adjacent-to-capital spawn spot remains');
});

test('12.26 shared TV is a broadcast: no side panels, captain chips, camera returns to whole galaxy', () => {
  const css = read('public/tv-ui.css'), tv = read('public/tv.js'), html = read('public/index.html');
  assert.doesNotMatch(html, /id="side"/, '12.34.0: side column removed from DOM, not CSS-hidden'); assert.match(html, /id="minimap"/);
  assert.match(html, /id="captainChips"/); assert.match(html, /id="eraName"/);
  assert.match(tv, /captainChips/);
  assert.match(tv, /T - lastActionT > 7/, 'quiet camera eases back to whole-galaxy view');
  assert.match(tv, /lastActionT = T/, 'action focus feeds the camera director');
});

test('12.26 phone command deck: advisor next action, ENGAGE, idle cycling', () => {
  const html = read('public/play.html'), js = read('public/play.js'), css = read('public/mobile.css');
  assert.match(html, /id="commandDeck"/);
  assert.match(js, /renderCommandDeck/);
  assert.match(js, /deckEngage/); assert.match(js, /NEXT IDLE/);
  assert.match(js, /data-advisor-engage/);
  assert.match(css, /#commandDeck\{/);
  assert.match(css, /\.sheetbox\{[^}]*border-radius:20px 20px 0 0/, 'deep systems open as bottom sheets');
});
