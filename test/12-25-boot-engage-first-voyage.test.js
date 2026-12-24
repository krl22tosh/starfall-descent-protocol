'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const E = require('../engine');
const Turn = require('../turn');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('12.25 server.js and every public/*.js parse (boot + TV shared-view regressions)', () => {
  // Explicitly parse-check the entry point, not just library modules: the
  // 12.24 broadcast feed shipped a SyntaxError in server.js itself.
  execFileSync(process.execPath, ['--check', path.join(root, 'server.js')]);
  for (const f of fs.readdirSync(root).filter(x => x.endsWith('.js'))) {
    execFileSync(process.execPath, ['--check', path.join(root, f)]);
  }
  // Every browser script too: 12.24.1 shipped a SyntaxError in public/tv.js
  // (a collapsed line hid a closing brace inside a // comment), which killed
  // the /tv and /browsertv shared view while the HTML still served 200.
  for (const f of fs.readdirSync(path.join(root, 'public')).filter(x => x.endsWith('.js'))) {
    execFileSync(process.execPath, ['--check', path.join(root, 'public', f)]);
  }
});

test('12.25 ENGAGE standing order attacks during turn resolution', () => {
  const g = E.createGame(122501, []);
  const p = E.addPlayer(g, 'Engage Captain', 'Vanguard', {});
  p.stats.agi = 20; // deterministic hit: d20 + 20 always beats the need of 8
  const ship = g.fleets.find(f => f.playerId === p.id && (f.atk || 0) > 0 && f.unitDesign !== 'settler');
  assert.ok(ship, 'captain starts with a warship');
  const spot = E.SF.neighbors(ship.q, ship.r).find(t => g.tiles[E.SF.key(t.q, t.r)] && g.tiles[E.SF.key(t.q, t.r)].t !== 'hole');
  assert.ok(spot, 'adjacent hex exists');
  const foe = { id: 'foe1225', owner: 'choir', type: 'Drone', name: 'Choir Drone',
    q: spot.q, r: spot.r, hp: 500, maxHp: 500, shield: 0, maxShield: 0,
    atk: 1, move: 2, vision: 2, range: 1, mp: 0, ap: 0, ev: 0 };
  g.fleets.push(foe);
  ship.range = Math.max(1, ship.range || 1); ship.ap = 2; ship.mp = ship.move;
  E.explore(g, foe.q, foe.r, 3); E.computeVisible(g);
  E.act(g, p, 'unitOrder', { id: ship.id, order: 'engage', targetId: foe.id });
  assert.equal(ship.orders.mode, 'engage');

  // Manual actions during resolution stay blocked, and a client cannot
  // spoof the internal standing-order flag through the action payload.
  g.resolving = true;
  assert.throws(() => E.act(g, p, 'attack', { unitId: ship.id, id: foe.id }), /galaxy is moving/);
  assert.throws(() => E.act(g, p, 'attack', { unitId: ship.id, id: foe.id, standingOrder: true }), /galaxy is moving/);
  assert.equal(foe.hp, 500, 'blocked manual attacks dealt no damage');

  // The real path: server resolveNow() sets g.resolving = true, then calls
  // Turn.resolveTurn, whose unit-orders phase runs executePlayerOrders.
  // Before 12.25 the ENGAGE auto-attack threw 'The galaxy is moving' and the
  // throw was silently swallowed, so the target never took damage.
  Turn.resolveTurn(g, null, { enemies: true, world: true, narr: false });
  g.resolving = false;
  assert.ok(foe.hp < 500, `engage target hull dropped during resolution (hp=${foe.hp})`);
  assert.ok(!g.log.some(l => /could not fire/.test(l.text)), 'no swallowed engage failure was logged');
});

test('12.25 First Voyage: quick mode is offered at join and only starts a fresh campaign', () => {
  const html = read('public/play.html'), play = read('public/play.js'), server = read('server.js');
  assert.match(html, /id="modeChoice"/);
  assert.match(html, /data-mode="quick"[^>]*><b>FIRST VOYAGE · QUICK PLAY<\/b>/);
  assert.match(html, /data-mode="standard"/);
  assert.match(play, /mode: selMode/, 'join emit carries the chosen mode');
  // Server honors the choice only before anyone has joined / cycle 1, so it
  // can never restart a campaign other captains are already playing.
  assert.match(server, /wantMode !== g\.mode && g\.players\.length === 0 && g\.turn === 1/);
  assert.match(server, /restart\(true, wantMode\)/);
  // Quick mode is real engine state, not a label.
  const quick = E.createGame(122502, [], { mode: 'quick' });
  assert.equal(quick.mode, 'quick');
  assert.equal(quick.doom.turn, 30);
  assert.equal(E.publicState(quick, {}).mode, 'quick');
  const standard = E.createGame(122503, [], {});
  assert.equal(standard.mode, 'standard');
  assert.equal(standard.doom.turn, 45);
});

test('12.25 ignorable systems look ignorable for a new captain', () => {
  const play = read('public/play.js');
  assert.match(play, /isEarlyGame = \(\) => !!S && S\.turn < 10 && !\(S\.factions \|\| \[\]\)\.some\(f => f\.met\)/);
  for (const title of ['CONTRACTS', 'EXPEDITIONS & LOGISTICS', 'GALACTIC THREATS']) {
    assert.match(play, new RegExp(`laterWrap\\('${title}'`), `${title} collapses early`);
  }
  assert.match(play, /WHEN YOU'RE READY · optional for now/);
  assert.match(play, /\[data-empire-sub="diplomacy"\]/, 'diplomacy tab is badged early');
  assert.match(play, /safe to ignore until first contact/);
});
