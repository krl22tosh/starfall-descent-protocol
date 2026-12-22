#!/usr/bin/env node
'use strict';
/* STARFALL automated playtest. Bots play full campaigns through the same engine entry points the server uses
 * (E.act, the per-action reward checks, Turn.resolveTurn and the post-turn subsystems) and the run fails if any
 * invariant breaks: the cycle stops advancing, a subsystem faults, a resource goes negative or non-finite, a captain
 * stops holding three directives, state stops serializing, or a cycle blows its time budget.
 * It also prints balance numbers (directive completion, cache distribution, streaks, idle assets) so the reward
 * economy can be tuned from data.   Usage: node scripts/playtest.js [games=3] [cycles=40] [bots=2] [--quiet]
 */
const path = require('path'); const root = path.join(__dirname, '..'); const R = f => require(path.join(root, f));
const E = R('engine'), T = R('turn'), Directives = R('directives'), Crew = R('crew'), Training = R('training'), Personality = R('personality');
const Campaign = R('campaign'), Storylines = R('storylines'), Expansion = R('expansion'), LF = R('living_frontier'), LW = R('living_worlds'), Chron = R('chronicle'), Telemetry = R('telemetry'), Advisor = R('advisor');
const args = process.argv.slice(2).filter(a => !a.startsWith('--')); const quiet = process.argv.includes('--quiet');
const GAMES = +args[0] || 3, CYCLES = +args[1] || 40, BOTS = Math.max(1, Math.min(4, +args[2] || 2)), CYCLE_BUDGET_MS = +process.env.PLAYTEST_CYCLE_MS || 4000;
const SF = E.SF, H = { log: E.log, fx: E.fx, gainXp: E.gainXp, explore: E.explore, score: E.civilizationScore };
let rs = 1; const rnd = () => (rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0) / 4294967296, pick = a => a[Math.floor(rnd() * a.length)];
const problems = [];
const bad = (seed, turn, msg) => { if (problems.length < 40) problems.push(`[seed ${seed} cycle ${turn}] ${msg}`); };
let tracking = 0; const act = (g, p, type, a) => { try { const r = E.act(g, p, type, a || {}); Directives.check(g, p, H); Crew.check(g, H); Training.check(g, p, H); return r; } catch (e) { if (!(e instanceof Error) || e.constructor !== Error) bad(tracking, g.turn, `${type} threw ${e && e.constructor && e.constructor.name}: ${e && e.message}`); return null; } };

function playBot(g, p) {
  p.ready = false;
  const own = g.colonies.filter(c => c.ownerPid === p.id), res = p.civ.resources;
  // research: keep something going and a short queue behind it
  const avail = Object.keys(E.TECHS).filter(id => !p.techs.includes(id) && E.TECHS[id]);
  const cost = id => E.TECHS[id].cost || 999;
  if (!p.researching && avail.length) act(g, p, 'research', { tech: avail.sort((a, b) => cost(a) - cost(b))[0] });
  for (const id of avail.sort((a, b) => cost(a) - cost(b)).slice(0, 4)) if ((p.researchQueue || []).length < 3) act(g, p, 'researchQueue', { op: 'add', tech: id });
  // units: settlers found, explorers explore, warships hunt
  for (const u of g.fleets.filter(f => f.owner === 'terran' && f.playerId === p.id && f.hp > 0 && !f.embarkedOn)) {
    if (u.unitDesign === 'settler') {
      const here = g.tiles[`${u.q},${u.r}`];
      if (here && here.t === 'system' && !g.colonies.some(c => c.q === u.q && c.r === u.r)) { act(g, p, 'colonize', { unitId: u.id }); continue; }
      const flood = SF.dijkstra(u, E.costFn(g, u), u.mp || 3);
      const site = Object.values(g.tiles).filter(t => t.t === 'system' && flood.cost.get(`${t.q},${t.r}`) > 0 && !g.colonies.some(c => c.q === t.q && c.r === t.r)).sort((a, b) => flood.cost.get(`${a.q},${a.r}`) - flood.cost.get(`${b.q},${b.r}`))[0];
      if (site) act(g, p, 'move', { unitId: u.id, q: site.q, r: site.r });
    } else if (u.id !== p.fleetId && (!u.orders || !u.orders.mode || u.orders.mode === 'none')) { act(g, p, 'unitOrder', { id: u.id, order: 'auto_explore' }); }
    else { const foes = g.fleets.filter(x => x.hp > 0 && x.owner !== 'terran' && SF.dist(x, u) <= (u.range || 2)); if (foes.length) { p.activeFleetId = u.id; act(g, p, 'attack', { kind: 'fleet', id: foes[0].id }); } }
  }
  // cities: keep every queue busy
  for (const c of own) {
    if ((c.queue || []).length >= 2) continue;
    const open = Object.values(g.tiles).filter(t => t.own === `player:${p.id}` && SF.dist(c, t) > 0 && SF.dist(c, t) <= 2 && t.t !== 'hole' && !t.structure && !t.cityBuilding && !g.colonies.some(z => z.q === t.q && z.r === t.r));
    const buildable = Object.keys(E.BUILD).filter(id => !c.buildings.includes(id) && (E.BUILDING_RULES[id] || {}).hex !== 'orbital');
    let done = false; for (const id of buildable.sort(() => rnd() - .5).slice(0, 4)) { const t = open.length && pick(open); if (t && act(g, p, 'cityConstruct', { colony: c.id, building: id, q: t.q, r: t.r })) { done = true; break; } }
    if (!done) act(g, p, 'cityQueue', { colony: c.id, item: 'unit:' + pick(Object.keys(E.UNIT_PRODUCTION)) });
  }
  // reward loop: open caches at once, answer offers, reroll a stalled directive
  while (Directives.ensure(p).caches > 0) { if (!act(g, p, 'openCache', {})) break; }
  for (const o of Personality.view(g, p).offers) act(g, p, 'respondOffer', { id: o.id, accept: rnd() < .6 });
  const stalled = Directives.view(g, p).list.find(d => !d.empty && !d.done && d.expiresIn <= 1 && d.pct < 30); if (stalled && rnd() < .5) act(g, p, 'directiveReroll', { slot: stalled.tier });
  p.ready = true;
}

function resolve(g) {
  const idle = Telemetry.snapshotIdle(g), t0 = Date.now();
  g.resolving = true;
  const steps = [['resolveTurn', () => T.resolveTurn(g, null, { enemies: true, world: true, narr: false })], ['campaign', () => { Campaign.tick(g); Campaign.advance(g); Campaign.observe(g); }], ['storylines', () => Storylines.tick(g)], ['expansion', () => Expansion.tick(g)], ['frontier', () => LF.tick(g)], ['worlds', () => LW.tick(g)], ['chronicle', () => Chron.tick(g)], ['visibility', () => E.computeVisible(g)]];
  for (const [name, fn] of steps) { try { fn(); } catch (e) { bad(tracking, g.turn, `post-turn ${name} threw: ${e && e.stack ? e.stack.split('\n').slice(0, 2).join(' | ') : e}`); } }
  g.resolving = false; const ms = Date.now() - t0; Telemetry.record(g, { ms, idle }); return ms;
}

const totals = { cycles: 0, ms: 0, slow: 0 };
for (let s = 1; s <= GAMES; s++) {
  tracking = s; rs = s * 104729;
  const crew = ['Ann', 'Bo', 'Cy', 'Di'].slice(0, BOTS).map((n, i) => ({ name: n, class: ['Builder', 'Vanguard', 'Scout', 'Engineer'][i] }));
  const g = E.createGame(s * 7717, crew);
  for (let c = 0; c < CYCLES && g.phase === 'play'; c++) {
    const before = g.turn;
    g.players.forEach(p => { try { playBot(g, p); } catch (e) { bad(s, g.turn, `bot threw: ${e && e.stack ? e.stack.split('\n').slice(0, 2).join(' | ') : e}`); } p.ready = true; });
    const ms = resolve(g); totals.cycles++; totals.ms += ms; if (ms > CYCLE_BUDGET_MS) { totals.slow++; bad(s, g.turn, `cycle took ${ms} ms (budget ${CYCLE_BUDGET_MS})`); }
    if (g.phase === 'play' && g.turn !== before + 1) bad(s, g.turn, `cycle did not advance (${before} -> ${g.turn})`);
    for (const p of g.players) {
      for (const [k, v] of Object.entries(p.civ.resources)) if (!Number.isFinite(v) || v < 0) bad(s, g.turn, `${p.name} resource ${k} = ${v}`);
      const v = Directives.view(g, p); if (v.list.length !== 3 || v.list.some(x => x.empty)) bad(s, g.turn, `${p.name} does not hold three directives`);
      if (p.dir.caches < 0 || p.dir.streak < 0) bad(s, g.turn, `${p.name} negative cache/streak`);
    }
    if ((g.faults || []).length) { bad(s, g.turn, `phase faults: ${g.faults.map(f => f.phase + ':' + f.message).join('; ')}`); g.faults = []; }
    try { JSON.stringify(E.publicState(g)); } catch (e) { bad(s, g.turn, `publicState not serializable: ${e.message}`); }
  }
  if (!quiet) {
    const sum = Telemetry.summary(g);
    console.log(`\nGame ${s}: ${g.turn} cycles, phase ${g.phase}, era ${sum.era}, crew goals ${sum.crew.goals} (lapsed ${sum.crew.lapsed}), races ${sum.crew.races}, avg idle assets ${sum.cycle.avgIdleAssets}`);
    for (const p of sum.players) console.log(`  ${p.name.padEnd(4)} cities ${String(p.cities).padStart(2)} | directives ${p.directives.completed}/${p.directives.issued} (rate ${p.directives.completionRate}%, rerolls ${p.directives.rerolled}) | best streak ${p.bestStreak} | caches ${p.caches.opened} [C${p.caches.common} R${p.caches.rare} E${p.caches.epic} L${p.caches.legendary} U${p.caches.unique}] | training ${p.training && p.training.graduated ? 'done' : (p.training ? p.training.done + '/5' : '-')}`);
  }
}
console.log(`\nPLAYTEST ${problems.length ? 'FAILED' : 'PASSED'}: ${GAMES} games x ${CYCLES} cycles x ${BOTS} bots; avg cycle ${Math.round(totals.ms / Math.max(1, totals.cycles))} ms, ${totals.slow} slow cycles.`);
problems.forEach(p => console.log('  ! ' + p));
process.exit(problems.length ? 1 : 0);
