'use strict';
/* STARFALL 12.14.0 — Crew Goals (co-op) and Rivalry Races (head-to-head).
 *
 * Phones around one TV are a social setup, so the loop needs shared stakes as well as personal ones:
 *  - CREW GOAL: one shared objective. Every captain's progress is pooled; when the pool reaches the target
 *    everyone is rewarded. Chained goals build a crew streak that raises the payout.
 *  - RIVALRY RACE: first captain to hit the target wins the big prize. Everyone else is paid in proportion
 *    to how far they got, so nobody leaves empty-handed. Needs at least two captains.
 * State lives on `g.crew`. Everything is deterministic for a seed and never throws on malformed state.
 */
const Directives = require('./directives');

const GOAL_LIFETIME = 10, RACE_LIFETIME = 6, RACE_GAP = 2;
const GOAL_TEMPLATES = {
  explore: { metric: 'explored', title: 'Map the Reach', verb: (n, c) => `Together, chart ${n} new hexes.`, per: 18 },
  build: { metric: 'builds', title: 'Raise the Fleet Yards', verb: n => `Together, complete ${n} districts or wonders.`, per: 3 },
  hunt: { metric: 'kills', title: 'Break the Blockade', verb: n => `Together, destroy ${n} hostile fleets.`, per: 3 },
  tech: { metric: 'techs', title: 'Pool the Archives', verb: n => `Together, master ${n} technologies.`, per: 2 },
  claim: { metric: 'territory', title: 'Hold the Frontier', verb: n => `Together, claim ${n} more hexes.`, per: 8 }
};
const RACE_TEMPLATES = {
  explore: { metric: 'explored', title: 'Pathfinder Sprint', verb: n => `First to chart ${n} new hexes.`, base: 14, scale: true },
  build: { metric: 'builds', title: 'Builders\u2019 Race', verb: n => `First to complete ${n} districts or wonders.`, base: 2 },
  hunt: { metric: 'kills', title: 'Bounty Hunt', verb: n => `First to destroy ${n} hostile fleets.`, base: 2 },
  tech: { metric: 'techs', title: 'Eureka Race', verb: n => `First to master ${n} technologies.`, base: 2 },
  claim: { metric: 'territory', title: 'Land Grab', verb: n => `First to claim ${n} more hexes.`, base: 6, scale: true }
};
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
function hash(str) { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

function ensure(g) {
  if (!g.crew || typeof g.crew !== 'object') g.crew = {};
  const c = g.crew;
  c.goal = c.goal && typeof c.goal === 'object' ? c.goal : null;
  c.race = c.race && typeof c.race === 'object' ? c.race : null;
  c.streak = num(c.streak); c.best = num(c.best); c.seq = num(c.seq); c.lastRaceEnd = num(c.lastRaceEnd);
  c.history = Array.isArray(c.history) ? c.history.slice(-6) : [];
  c.totals = c.totals && typeof c.totals === 'object' ? c.totals : { goals: 0, goalsFailed: 0, races: 0 };
  return c;
}
const crewPlayers = g => (g.players || []).filter(p => p && p.civ);
const sc = g => 1 + Math.min(1.5, num(g.turn) / 40);

function snap(g, players, metric) { const out = {}; for (const p of players) out[p.id] = Directives.metric(g, p, metric); return out; }

function newGoal(g) {
  const c = ensure(g), players = crewPlayers(g), n = Math.max(1, players.length);
  const rnd = rng(hash(`${g.seed}|crew|goal|${c.seq++}|${g.turn}`));
  const ids = Object.keys(GOAL_TEMPLATES), lastTpl = c.goal && c.goal.tpl;
  const pool = ids.filter(i => i !== lastTpl); const tpl = pool[Math.floor(rnd() * pool.length)], T = GOAL_TEMPLATES[tpl];
  const target = Math.max(2, Math.round(T.per * n * (T.metric === 'explored' || T.metric === 'territory' ? sc(g) : 1 + Math.min(1, num(g.turn) / 60))));
  return { id: `cg${c.seq}`, tpl, title: T.title, desc: T.verb(target), metric: T.metric, target, base: snap(g, players, T.metric), born: g.turn, expires: g.turn + GOAL_LIFETIME, done: false };
}
function newRace(g) {
  const c = ensure(g), players = crewPlayers(g);
  const rnd = rng(hash(`${g.seed}|crew|race|${c.seq++}|${g.turn}`));
  const ids = Object.keys(RACE_TEMPLATES), lastTpl = c.race && c.race.tpl;
  const pool = ids.filter(i => i !== lastTpl); const tpl = pool[Math.floor(rnd() * pool.length)], T = RACE_TEMPLATES[tpl];
  const target = Math.max(1, Math.round(T.base * (T.scale ? sc(g) : 1)));
  return { id: `rc${c.seq}`, tpl, title: T.title, desc: T.verb(target), metric: T.metric, target, base: snap(g, players, T.metric), born: g.turn, expires: g.turn + RACE_LIFETIME, winner: null, done: false };
}

function progressFor(g, p, ev) { return Math.max(0, Directives.metric(g, p, ev.metric) - num(ev.base[p.id] !== undefined ? ev.base[p.id] : Directives.metric(g, p, ev.metric))); }
function goalProgress(g, goal) { return crewPlayers(g).reduce((n, p) => n + progressFor(g, p, goal), 0); }

function payout(g, p, mult, big, H, why) {
  const rnd = rng(hash(`${g.seed}|crew|pay|${p.id}|${g.turn}|${why}`));
  const res = Directives.bundle(g, rnd, big ? 3 : 2, mult); for (const k of Object.keys(res)) res[k] = Math.round(res[k]);
  Directives.grant(p, res); return res;
}

function check(g, H) {
  const c = ensure(g), players = crewPlayers(g), events = [];
  if (!players.length) return events;
  if (!c.goal) c.goal = newGoal(g);
  if (!c.race && players.length >= 2) c.race = newRace(g);
  if (c.goal && !c.goal.done && goalProgress(g, c.goal) >= c.goal.target) {
    const goal = c.goal; goal.done = true; goal.doneTurn = g.turn; c.streak++; c.best = Math.max(c.best, c.streak); c.totals.goals++;
    const mult = 1 + Math.min(1, (c.streak - 1) * 0.25);
    for (const p of players) { const res = payout(g, p, mult, true, H, 'goal'); Directives.addCache(p, 1 + (c.streak >= 3 ? 1 : 0)); if (H && H.gainXp) H.gainXp(g, p, Math.round(60 * mult)); events.push({ kind: 'crewGoal', pid: p.id, title: goal.title, res, caches: 1 + (c.streak >= 3 ? 1 : 0), streak: c.streak }); }
    c.history.push({ kind: 'goal', title: goal.title, result: 'complete', turn: g.turn });
    if (H && H.log) H.log(g, `CREW GOAL COMPLETE: ${goal.title}. Every captain is rewarded${c.streak >= 2 ? ` (crew streak ${c.streak})` : ''}.`, 'sys');
    if (H && H.fx) H.fx(g, 'crewGoal', { title: goal.title, streak: c.streak, color: '#ffd166' });
  }
  const race = c.race;
  if (race && !race.done && players.length >= 2) {
    const winner = players.map(p => ({ p, prog: progressFor(g, p, race) })).filter(x => x.prog >= race.target).sort((a, b) => b.prog - a.prog)[0];
    if (winner) settleRace(g, H, winner.p, events);
  }
  return events;
}

function settleRace(g, H, winner, events) {
  const c = ensure(g), race = c.race, players = crewPlayers(g);
  race.done = true; race.winner = winner ? winner.id : null; race.doneTurn = g.turn; c.lastRaceEnd = g.turn; c.totals.races++;
  const standings = players.map(p => ({ p, prog: Math.min(race.target, progressFor(g, p, race)) })).sort((a, b) => b.prog - a.prog);
  if (winner) { const res = payout(g, winner, 2, true, H, 'race'); Directives.addCache(winner, 2); if (H && H.gainXp) H.gainXp(g, winner, 100); events.push({ kind: 'raceWin', pid: winner.id, title: race.title, res, caches: 2 }); }
  else if (standings[0] && standings[0].prog > 0) { Directives.addCache(standings[0].p, 1); events.push({ kind: 'raceLead', pid: standings[0].p.id, title: race.title, caches: 1 }); }
  for (const s of standings) { if (winner && s.p.id === winner.id) continue; const ratio = s.prog / race.target; if (ratio > 0) { const res = payout(g, s.p, 0.5 * ratio, false, H, 'consolation'); events.push({ kind: 'raceConsolation', pid: s.p.id, title: race.title, res, pct: Math.round(ratio * 100) }); } }
  c.history.push({ kind: 'race', title: race.title, result: winner ? `won by ${winner.name}` : 'unclaimed', turn: g.turn });
  if (H && H.log) H.log(g, winner ? `RIVALRY RACE WON: ${winner.name} takes "${race.title}".` : `The "${race.title}" race ends unclaimed.`, 'sys');
  if (H && H.fx) H.fx(g, 'raceEnd', { title: race.title, winner: winner ? winner.name : null, color: winner ? winner.color : '#9fb3c8' });
}

/** Once per resolved cycle (after g.turn advances). */
function tick(g, H) {
  const c = ensure(g), players = crewPlayers(g); if (!players.length) return;
  check(g, H);
  if (c.goal && c.goal.done) c.goal = newGoal(g);
  else if (c.goal && g.turn > c.goal.expires) { c.totals.goalsFailed++; if (c.streak > 0 && H && H.log) H.log(g, `The crew goal "${c.goal.title}" lapsed. Crew streak reset.`, 'sys'); c.history.push({ kind: 'goal', title: c.goal.title, result: 'lapsed', turn: g.turn }); c.streak = 0; c.goal = newGoal(g); }
  if (players.length >= 2) {
    if (c.race && !c.race.done && g.turn > c.race.expires) settleRace(g, H, null, []);
    if (!c.race || (c.race.done && g.turn - c.lastRaceEnd >= RACE_GAP)) c.race = newRace(g);
  } else c.race = null;
  c.history = c.history.slice(-6);
}

function view(g, p) {
  const c = ensure(g), players = crewPlayers(g);
  if (!c.goal && players.length) c.goal = newGoal(g);
  if (!c.race && players.length >= 2) c.race = newRace(g);
  const goal = c.goal && { id: c.goal.id, title: c.goal.title, desc: c.goal.desc, target: c.goal.target, progress: Math.min(c.goal.target, goalProgress(g, c.goal)), done: !!c.goal.done, expiresIn: Math.max(0, c.goal.expires - g.turn + 1), mine: p ? progressFor(g, p, c.goal) : 0, contributions: players.map(q => ({ id: q.id, name: q.name, color: q.color, value: progressFor(g, q, c.goal) })) };
  if (goal) goal.pct = Math.round(goal.progress / goal.target * 100);
  const race = c.race && { id: c.race.id, title: c.race.title, desc: c.race.desc, target: c.race.target, done: !!c.race.done, winner: c.race.winner, expiresIn: Math.max(0, c.race.expires - g.turn + 1), standings: players.map(q => ({ id: q.id, name: q.name, color: q.color, progress: Math.min(c.race.target, progressFor(g, q, c.race)), pct: Math.round(Math.min(c.race.target, progressFor(g, q, c.race)) / c.race.target * 100) })).sort((a, b) => b.progress - a.progress) };
  return { goal, race, streak: c.streak, best: c.best, history: c.history.slice(-4), totals: c.totals };
}

module.exports = { ensure, check, tick, view, GOAL_LIFETIME, RACE_LIFETIME, GOAL_TEMPLATES, RACE_TEMPLATES };
