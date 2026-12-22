'use strict';
/* STARFALL 12.14.0 — Captain Training: a five-step guided opening that teaches the core loop
 * (found, research, build, explore, hold out) and pays out as it goes, so a new player's first minutes
 * are a chain of small wins instead of a wall of menus. State lives on `p.tut`; the module never throws.
 */
const Directives = require('./directives');

const STEPS = [
  { id: 'found', title: 'Found your first city', hint: 'Select your Settler Convoy, move it onto a system hex and found a city.', reward: { credits: 120, food: 40 } },
  { id: 'research', title: 'Begin research', hint: 'Open the Research tab and choose a technology (or queue one).', reward: { crystals: 25, influence: 6 } },
  { id: 'build', title: 'Raise a district', hint: 'Open your city and place a district on a green hex. Production completes over a few cycles.', reward: { alloys: 60, credits: 80 } },
  { id: 'explore', title: 'Chart the dark', hint: 'Move a ship or set it to Auto Explore until 12 new hexes are revealed.', reward: { crystals: 20, food: 50 }, extra: 12 },
  { id: 'endure', title: 'Complete three cycles', hint: 'End your turn. Keep the city producing and your directives moving.', reward: { credits: 200, alloys: 80 }, cycles: 3 }
];
const FINAL_CACHES = 2;
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);

function ensure(g, p) {
  if (!p.tut || typeof p.tut !== 'object') p.tut = { done: [], claimed: false, startTurn: num(g && g.turn), exploreBase: null };
  const t = p.tut; t.done = Array.isArray(t.done) ? t.done.filter(id => STEPS.some(s => s.id === id)) : [];
  t.claimed = !!t.claimed; t.startTurn = num(t.startTurn);
  if (t.exploreBase === null || t.exploreBase === undefined) t.exploreBase = Directives.metric(g, p, 'explored');
  return t;
}
function met(g, p, t, step) {
  const own = (g.colonies || []).filter(c => c.ownerPid === p.id);
  switch (step.id) {
    case 'found': return own.length > 0 || num(p.founded) > 0;
    case 'research': return !!p.researching || (p.techs || []).length > 0 || ((p.researchQueue || []).length > 0);
    case 'build': return num(p.builds) >= 1 || own.some(c => (c.buildings || []).length > 0);
    case 'explore': return Directives.metric(g, p, 'explored') - num(t.exploreBase) >= step.extra;
    case 'endure': return num(g.turn) - t.startTurn >= step.cycles;
    default: return false;
  }
}
/** Pay out any newly met steps in order. Safe to call after every action and every cycle. */
function check(g, p, H) {
  if (!g || !p || !p.civ) return [];
  const t = ensure(g, p); if (t.claimed) return [];
  const events = [];
  for (const step of STEPS) {
    if (t.done.includes(step.id)) continue;
    if (!met(g, p, t, step)) continue;           // steps may complete out of order; each pays once
    t.done.push(step.id); Directives.grant(p, step.reward); if (H && H.gainXp) H.gainXp(g, p, 25);
    events.push({ kind: 'trainingStep', id: step.id, title: step.title, reward: step.reward });
    if (H && H.log) H.log(g, `${p.name} completes training: ${step.title}.`, 'sys');
    if (H && H.fx) H.fx(g, 'training', { pid: p.id, name: p.name, title: step.title, left: STEPS.length - t.done.length, color: p.color });
  }
  if (t.done.length >= STEPS.length) {
    t.claimed = true; Directives.addCache(p, FINAL_CACHES); if (H && H.gainXp) H.gainXp(g, p, 150);
    events.push({ kind: 'trainingComplete', caches: FINAL_CACHES });
    if (H && H.log) H.log(g, `${p.name} graduates Captain Training and recovers ${FINAL_CACHES} salvage caches.`, 'sys');
    if (H && H.fx) H.fx(g, 'training', { pid: p.id, name: p.name, title: 'TRAINING COMPLETE', left: 0, graduated: true, color: p.color });
  }
  return events;
}
function view(g, p) {
  if (!g || !p) return null;
  const t = ensure(g, p);
  const steps = STEPS.map(s => ({ id: s.id, title: s.title, hint: s.hint, done: t.done.includes(s.id), reward: s.reward }));
  const next = steps.find(s => !s.done) || null;
  return { active: !t.claimed, done: t.done.length, total: STEPS.length, next, steps, finalCaches: FINAL_CACHES };
}
module.exports = { ensure, check, view, STEPS, FINAL_CACHES };
