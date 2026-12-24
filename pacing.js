'use strict';
/* STARFALL 12.14.0 — Pacing: Eras, Catch-up and the Victory Path.
 *
 * Mid-game is where strategy games usually go flat, so this module gives the campaign a shape:
 *  - ERAS every 20 cycles. Each era change is a milestone: everyone recovers a cache, and a rotating
 *    event (windfall, industrial surge, deep signal) gives the crew something to react to.
 *  - CATCH-UP. A captain whose civilization score trails the leader by a wide margin earns bonus directive
 *    and cache rewards, so a bad opening is recoverable and the leader is still rewarded for leading.
 *  - VICTORY PATH. Progress toward every enabled victory condition, so players always know what they are
 *    playing toward and which route is closest.
 * Helper functions are injected so this module has no engine dependency. It never throws on malformed state.
 */
const Directives = require('./directives');

const ERA_LENGTH = 20;
const ERAS = ['FRONTIER', 'EXPANSION', 'CONVERGENCE', 'CRISIS', 'ASCENDANCY'];
const ERA_TAGLINE = [
  'Find your footing. Every hex is new.',
  'Claim ground and raise your first wonders.',
  'The great powers collide. Alliances matter now.',
  'The Reach strains. Only prepared fleets survive.',
  'Whoever reaches the Beyond writes what comes next.'
];
const DEFAULT_VICTORIES = ['military', 'economic', 'ascension', 'diplomatic'];
const CATCHUP_AT = 0.6, CATCHUP_HARD_AT = 0.35, CATCHUP_MIN_LEADER = 200;
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);

function eraOf(turn) { return Math.min(ERAS.length - 1, Math.floor(Math.max(0, num(turn)) / ERA_LENGTH)); }
function ensure(g) {
  if (!g.pacing || typeof g.pacing !== 'object') g.pacing = {};
  const x = g.pacing; x.era = Number.isFinite(Number(x.era)) ? Number(x.era) : eraOf(g.turn);
  x.events = Array.isArray(x.events) ? x.events.slice(-6) : []; return x;
}

function updateCatchup(g, X) {
  const players = (g.players || []).filter(p => p && p.civ);
  for (const p of players) p.catchup = 0;
  if (players.length < 2 || !X || !X.score) return;
  const scores = players.map(p => ({ p, s: num(X.score(g, p.id)) }));
  const leader = Math.max(...scores.map(x => x.s));
  if (leader < CATCHUP_MIN_LEADER) return;
  for (const { p, s } of scores) p.catchup = s < leader * CATCHUP_HARD_AT ? 0.5 : s < leader * CATCHUP_AT ? 0.25 : 0;
}

const EVENTS = [
  { id: 'windfall', title: 'SALVAGE WINDFALL', text: 'A convoy wreck drifts into your lanes. Every captain recovers a cache.', run(g, p, X) { Directives.addCache(p, 1); } },
  { id: 'surge', title: 'INDUSTRIAL SURGE', text: 'Foundries run hot across the Reach. Every city project jumps ahead.', run(g, p, X) { for (const c of (g.colonies || [])) if (c.ownerPid === p.id) { const q = c.queue && c.queue[0]; if (q && q.progress < q.required) q.progress = Math.min(q.required, q.progress + Math.max(1, Math.ceil(q.required * 0.5))); } } },
  { id: 'signal', title: 'DEEP SIGNAL', text: 'A pulse lights distant space. A swath of the map is revealed to every captain.', run(g, p, X) { const cs = (g.colonies || []).find(c => c.ownerPid === p.id); if (!cs || !X || !X.explore) return; const dirs = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]; const d = dirs[(num(g.turn) + p.id.length) % 6]; try { X.explore(g, cs.q + d[0] * 7, cs.r + d[1] * 7, 5, p.id); } catch (_) {} } }
];

function eraEvent(g, eraIdx, X) {
  const players = (g.players || []).filter(p => p && p.civ); const x = ensure(g);
  const picks = eraIdx === 1 ? [EVENTS[0]] : eraIdx === 2 ? [EVENTS[1]] : eraIdx === 3 ? [EVENTS[2]] : [EVENTS[0], EVENTS[1]];
  for (const ev of picks) {
    for (const p of players) { try { ev.run(g, p, X); } catch (_) {} }
    x.events.push({ turn: g.turn, id: ev.id, title: ev.title });
    if (X && X.log) X.log(g, `ERA EVENT · ${ev.title}: ${ev.text}`, 'sys');
    if (X && X.fx) X.fx(g, 'eraEvent', { title: ev.title, text: ev.text, color: '#7fd1ff' });
  }
  // Trailing captains get a second windfall so an era shift is a real comeback window.
  for (const p of players) if (num(p.catchup) > 0) { Directives.addCache(p, 1); if (X && X.log) X.log(g, `${p.name} receives relief supplies as the Reach turns an era.`, 'sys'); }
}

/** Once per resolved cycle (after g.turn advances). */
function tick(g, X) {
  const x = ensure(g); updateCatchup(g, X);
  const idx = eraOf(g.turn);
  if (idx > x.era) {
    x.era = idx;
    for (const p of (g.players || [])) if (p && p.civ) Directives.addCache(p, 1);
    if (X && X.log) X.log(g, `A NEW ERA BEGINS: ${ERAS[idx]}. ${ERA_TAGLINE[idx]}`, 'sys');
    if (X && X.fx) X.fx(g, 'era', { index: idx, name: ERAS[idx], tagline: ERA_TAGLINE[idx], color: '#ffd166' });
    eraEvent(g, idx, X);
  }
}

function victoryPath(g, p, X) {
  const gx = g.galaxy || {}, enabled = gx.sandbox ? [] : (Array.isArray(gx.victories) ? gx.victories : DEFAULT_VICTORIES);
  const res = (p.civ && p.civ.resources) || {}, out = [];
  const clamp = v => Math.max(0, Math.min(1, v));
  const rivals = ['choir', 'syndicate', 'helix'].map(fid => ({ fid, alive: (g.fleets || []).some(f => f.owner === fid && f.hp > 0) || (g.colonies || []).some(c => c.ownerFaction === fid) }));
  const score = X && X.score ? num(X.score(g, p.id)) : 0;
  const gate = (g.doom && !g.doom.defeated && g.turn < (g.doom.turn || 45) + 15) ? 'Gated until the Leviathan falls · ' : ''; // 12.23: every victory path is gated, not just economic
  const defs = {
    military: () => ({ title: 'Military Conquest', pct: clamp(rivals.filter(r => !r.alive).length / Math.max(1, rivals.length)), detail: `${gate}${rivals.filter(r => !r.alive).length} of ${rivals.length} rival powers broken.` }),
    economic: () => ({ title: 'Economic Dominance', pct: clamp(Math.min(num(res.credits) / 5000, num(res.alloys) / 1200, num(res.crystals) / 700, score / 1500)), detail: `${gate}${Math.floor(num(res.credits))}/5000 credits \u00b7 ${Math.floor(num(res.alloys))}/1200 alloys \u00b7 ${Math.floor(num(res.crystals))}/700 crystals \u00b7 score ${Math.floor(score)}/1500.` }),
    ascension: () => { const has = (p.techs || []).includes('exoticdrive'), prog = num(gx.endgame && gx.endgame.progress && gx.endgame.progress[p.id]); const techFrac = clamp((p.techs || []).length / Math.max(1, num(X && X.techCount) || 40)); return { title: 'Technological Ascension', pct: has ? clamp(0.5 + 0.5 * Math.min(1, prog / 3)) : clamp(0.5 * techFrac), detail: gate + (has ? `Frontier trials ${Math.min(3, prog)}/3.` : 'Research the Exotic Drive, then complete the frontier trials.') }; },
    diplomatic: () => { const allied = Object.values(g.playerDiplomacy || {}).filter(r => r && r.status === 'allied').length; const friendly = ['choir', 'syndicate', 'helix'].filter(fid => g.factions && g.factions[fid] && g.factions[fid].stance >= 4).length; return { title: 'Diplomatic Unity', pct: clamp((allied + friendly) / 3), detail: `${gate}${allied + friendly} of 3 lasting accords.` }; }
  };
  for (const id of enabled) if (defs[id]) { try { out.push({ id, ...defs[id]() }); } catch (_) {} }
  for (const v of out) v.pct = Math.round(v.pct * 100);
  return out.sort((a, b) => b.pct - a.pct);
}

function view(g, p, X) {
  const x = ensure(g), idx = eraOf(g.turn), players = (g.players || []).filter(q => q && q.civ);
  const ranked = X && X.ranked ? X.ranked : X && X.score ? players.map(q => ({ id: q.id, name: q.name, color: q.color, score: Math.floor(num(X.score(g, q.id))) })).sort((a, b) => b.score - a.score) : [];
  const victory = victoryPath(g, p, X);
  return {
    era: { index: idx, name: ERAS[idx], tagline: ERA_TAGLINE[idx], total: ERAS.length, nextIn: idx >= ERAS.length - 1 ? null : (idx + 1) * ERA_LENGTH - num(g.turn), events: x.events.slice(-3) },
    catchup: Math.max(0, num(p.catchup)), rank: Math.max(0, ranked.findIndex(r => r.id === p.id)) + 1, leader: ranked[0] || null, ranking: ranked,
    victory, closest: victory[0] || null, victoryUnlocksAt: 25
  };
}

module.exports = { ensure, tick, view, victoryPath, updateCatchup, eraOf, ERAS, ERA_LENGTH };
