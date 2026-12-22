'use strict';
/* STARFALL 12.16.0 — Telemetry. A small, bounded recorder so balance can be tuned from data.
 * Records, per resolved cycle: wall-clock resolution time, and how many idle assets each captain left on the
 * table when ending the turn. `summary()` rolls that together with the directive, cache, crew, training and
 * fault counters already kept on the game. Everything is plain JSON, capped in size, and never throws.
 */
const Advisor = require('./advisor');
const MAX_CYCLES = 120;
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);

function ensure(g) {
  if (!g.telemetry || typeof g.telemetry !== 'object') g.telemetry = {};
  const t = g.telemetry; t.cycles = Array.isArray(t.cycles) ? t.cycles : []; t.started = num(t.started) || Date.now(); return t;
}
/** Capture what captains are leaving idle right now. Call just before a cycle resolves. */
function snapshotIdle(g) {
  const out = {};
  for (const p of (g.players || [])) { try { const r = Advisor.readiness(g, p); out[p.id] = { total: r.total, units: r.idleUnits.length, cities: r.idleCities.length, research: r.noResearch ? 1 : 0 }; } catch (_) { out[p.id] = { total: 0, units: 0, cities: 0, research: 0 }; } }
  return out;
}
function record(g, info) {
  try {
    const t = ensure(g); const idle = (info && info.idle) || {}, ids = Object.keys(idle);
    t.cycles.push({ turn: num(g.turn), ms: Math.round(num(info && info.ms)), idle: ids.length ? Math.round(ids.reduce((n, k) => n + num(idle[k].total), 0) / ids.length * 10) / 10 : 0, players: (g.players || []).length, faults: (g.faults || []).length });
    while (t.cycles.length > MAX_CYCLES) t.cycles.shift();
  } catch (_) {}
}
const avg = (arr, f) => arr.length ? Math.round(arr.reduce((n, x) => n + num(f(x)), 0) / arr.length * 10) / 10 : 0;

function summary(g) {
  const t = ensure(g), cyc = t.cycles;
  const players = (g.players || []).map(p => {
    const d = p.dir && p.dir.totals ? p.dir.totals : {}, issued = num(d.issued), done = num(d.directives);
    return {
      id: p.id, name: p.name, level: p.level, streak: num(p.dir && p.dir.streak), bestStreak: num(p.dir && p.dir.best),
      directives: { issued, completed: done, expired: num(d.expired), rerolled: num(d.rerolled), completionRate: issued ? Math.round(done / Math.max(1, done + num(d.expired)) * 100) : null, fullSpectrum: num(d.fullSpectrum) },
      caches: { opened: num(d.opened), common: num(d.common), rare: num(d.rare), epic: num(d.epic), legendary: num(d.legendary), unique: num(d.unique), waiting: num(p.dir && p.dir.caches) },
      training: p.tut ? { done: (p.tut.done || []).length, graduated: !!p.tut.claimed } : null,
      catchup: num(p.catchup), cities: (g.colonies || []).filter(c => c.ownerPid === p.id).length
    };
  });
  const crew = g.crew || {};
  return {
    version: require('./package.json').version, turn: num(g.turn), uptimeMin: Math.round((Date.now() - num(t.started)) / 60000), players,
    cycle: { recorded: cyc.length, avgMs: avg(cyc, c => c.ms), maxMs: cyc.reduce((m, c) => Math.max(m, num(c.ms)), 0), avgIdleAssets: avg(cyc, c => c.idle), recent: cyc.slice(-20) },
    crew: { streak: num(crew.streak), best: num(crew.best), goals: num(crew.totals && crew.totals.goals), lapsed: num(crew.totals && crew.totals.goalsFailed), races: num(crew.totals && crew.totals.races) },
    era: g.pacing ? g.pacing.era : 0,
    faults: (g.faults || []).slice(-10)
  };
}
module.exports = { ensure, snapshotIdle, record, summary };
