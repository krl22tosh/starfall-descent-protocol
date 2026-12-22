'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const SF = E.SF;

function settlerGame(seed) { const g = E.createGame(seed, [{ name: 'Ann', class: 'Builder' }]); const p = g.players[0]; const s = g.fleets.find(f => f.playerId === p.id && f.unitDesign === 'settler'); p.civ.resources.credits = 9999; p.civ.resources.alloys = 9999; p.civ.resources.food = 9999; return { g, p, s }; }

test('12.16.1 nearest settlement sites are ranked by travel cost, capped, and exclude occupied or unexplored systems', () => {
  const { g, p, s } = settlerGame(161001); const sites = E.publicState(g).players[0].settleSites[s.id];
  assert.ok(sites.length >= 3 && sites.length <= 6);
  for (let i = 1; i < sites.length; i++) assert.ok(sites[i].cost >= sites[i - 1].cost, 'sorted nearest first');
  const explored = g.playerExplored[p.id]; for (const x of sites) { assert.ok(explored[`${x.q},${x.r}`], 'explored only'); assert.equal(g.tiles[`${x.q},${x.r}`].t, 'system'); assert.ok(x.turns >= 1 && x.cost > 0); }
});

test('12.16.1 every highlighted site can really be settled (parity with the founding action)', () => {
  const { g, p, s } = settlerGame(161002); const sites = E.publicState(g).players[0].settleSites[s.id];
  for (const x of sites.slice(0, 4)) { const copy = JSON.parse(JSON.stringify(g)); const g2 = E.upgrade(copy); const p2 = g2.players[0], s2 = g2.fleets.find(f => f.id === s.id); s2.q = x.q; s2.r = x.r; s2.ap = 1; assert.doesNotThrow(() => E.act(g2, p2, 'colonize', { unitId: s2.id }), `site ${x.name}`); assert.ok(g2.colonies.some(c => c.q === x.q && c.r === x.r)); }
});

test('12.16.1 a site taken by a colony or blocked by another unit disappears from the list; foreign territory only at war', () => {
  const { g, p, s } = settlerGame(161003); const first = E.publicState(g).players[0].settleSites[s.id][0];
  g.colonies.push({ id: 'cx', name: 'Taken', q: first.q, r: first.r, kind: 'rocky', pop: 1, hp: 50, maxHp: 50, buildings: [], wonders: [], ownerPid: 'someone', queue: [] });
  assert.ok(!E.publicState(g).players[0].settleSites[s.id].some(x => x.q === first.q && x.r === first.r), 'occupied system removed');
  const second = E.publicState(g).players[0].settleSites[s.id][0]; g.factions.helix.stance = 3; g.tiles[`${second.q},${second.r}`].own = 'helix'; g._terrRev = (g._terrRev || 0) + 1; // territory only changes inside computeTerritory, which bumps this revision
  assert.ok(!E.publicState(g).players[0].settleSites[s.id].some(x => x.q === second.q && x.r === second.r), 'territory of a non-hostile power is hidden (claimable only at war)');
});

test('12.16.1 players without a Settler Convoy get no site list and the memo stays bounded', () => {
  const { g, p, s } = settlerGame(161004); E.publicState(g); assert.ok(Object.keys(g._siteMemo).length <= 2);
  g.fleets = g.fleets.filter(f => f.id !== s.id); assert.deepEqual(E.publicState(g).players[0].settleSites, {});
});

test('12.16.1 the Settler class no longer advertises a fake "Found Colony" ability, and wording is consistent', () => {
  const fs = require('node:fs'), path = require('node:path'); const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.ok(!/name: 'Found Colony'/.test(read('engine.js')));
  const g = E.createGame(161005, [{ name: 'Sett', class: 'Settler' }]); assert.equal(E.publicState(g).players[0].ability.name, 'Field Repairs');
  const js = read('public/play.js'); assert.ok(!/FOUND CITY'/.test(js) && !/choose FOUND COLONY/.test(js), 'one name for the action'); assert.match(js, /FOUND SETTLEMENT/);
});

test('12.16.1 phone highlights only the nearest ranked sites (not every eligible system) and offers one-tap unit chips and site buttons', () => {
  const fs = require('node:fs'), path = require('node:path'); const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'play.js'), 'utf8');
  const start = js.indexOf("if(fleet?.unitDesign==='settler'&&fleet.hp>0){const sites="), block = js.slice(start, js.indexOf('g.restore();});}', start) + 16);
  assert.match(block, /me\.settleSites/); assert.ok(!/Object\.entries\(S\.tiles/.test(block), 'no longer loops over every tile');
  for (const k of ['data-unit-chip', 'ucd-chips', 'data-site', 'NEAREST PLACES TO FOUND A SETTLEMENT']) assert.ok(js.includes(k), k);
});

test('12.16.1 telemetry reports the running package version instead of a hard-coded one', () => {
  const pkg = require('../package.json'); const g = E.createGame(161010, [{ name: 'T', class: 'Scout' }]);
  assert.equal(require('../telemetry').summary(g).version, pkg.version);
});
