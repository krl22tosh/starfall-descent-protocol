'use strict';
/* STARFALL 3.1 — adaptive, server-authoritative campaign director. */
const OPS = [
  { id: 'survey', type: 'exploration', title: 'Chart the Frontier', description: 'Reveal new sectors of the Reach.', metric: 'explored', base: 6, step: 2, reward: { credits: 120, research: 35 }, bonusMetric: 'anomalies', bonusBase: 1, bonusReward: { crystals: 12 }, reputation: 'concord', consequence: 'Uncharted space remains a threat.' },
  { id: 'colonize', type: 'expansion', title: 'Secure the Frontier', description: 'Establish additional colonies for the crew.', metric: 'colonies', base: 2, step: 1, reward: { credits: 150, alloys: 35 }, bonusMetric: 'builds', bonusBase: 2, bonusReward: { alloys: 15 }, reputation: 'concord', consequence: 'The frontier will remain exposed.' },
  { id: 'hunt', type: 'combat', title: 'Break the Hostile Line', description: 'Destroy hostile fleets threatening the Reach.', metric: 'kills', base: 3, step: 1, reward: { credits: 180, alloys: 25 }, bonusMetric: 'kills', bonusBase: 5, bonusReward: { credits: 45 }, reputation: 'choir', consequence: 'Hostile forces continue to gather.' },
  { id: 'research', type: 'science', title: 'Advance the Protocol', description: 'Complete technologies to prepare for the Signal.', metric: 'techs', base: 2, step: 1, reward: { credits: 100, crystals: 20, research: 45 }, bonusMetric: 'anomalies', bonusBase: 2, bonusReward: { research: 25 }, reputation: 'helix', consequence: 'The crew loses valuable research time.' },
  { id: 'trade', type: 'diplomacy', title: 'Open the Trade Lanes', description: 'Connect settlements and stabilize the Reach economy.', metric: 'tradeRoutes', base: 1, step: 1, reward: { credits: 160, research: 20 }, bonusMetric: 'colonies', bonusBase: 3, bonusReward: { credits: 55 }, reputation: 'syndicate', consequence: 'Independent worlds turn to less reliable suppliers.' },
  { id: 'anomaly', type: 'investigation', title: 'Decode the Silent Signal', description: 'Investigate anomalous sites before their traces fade.', metric: 'anomalies', base: 2, step: 1, reward: { crystals: 30, research: 30 }, bonusMetric: 'explored', bonusBase: 10, bonusReward: { credits: 50 }, reputation: 'helix', consequence: 'The Signal remains poorly understood.' },
  { id: 'industry', type: 'logistics', title: 'Build the War Foundries', description: 'Expand the crew infrastructure for the coming conflict.', metric: 'builds', base: 3, step: 1, reward: { alloys: 45, credits: 90 }, bonusMetric: 'colonies', bonusBase: 2, bonusReward: { alloys: 20 }, reputation: 'concord', consequence: 'The crew enters the next engagement under-equipped.' }
];
const total = g => ({
  explored: Object.keys(g.explored || {}).length,
  colonies: (g.colonies || []).filter(c=>c.ownerPid).length,
  kills: (g.stats || {}).kills || 0,
  techs: new Set([...(g.empire && g.empire.techs || []), ...(g.players || []).flatMap(p => p.techs || [])]).size,
  tradeRoutes: (g.tradeRoutes || []).length,
  anomalies: (g.players || []).reduce((n, p) => n + (p.anoms || 0), 0),
  builds: (g.players || []).reduce((n, p) => n + (p.builds || 0), 0)
});
function ensure(g) {
  g.campaign = g.campaign || { schemaVersion: 2, id: `reach-${g.seed}`, chapter: 1, operationIndex: 0, active: null, history: [], legacy: { victories: 0, discoveries: 0, operations: 0 }, reputation: { concord: 0, choir: 0, syndicate: 0, helix: 0 } };
  const c = g.campaign;
  c.schemaVersion = 4; c.operationIndex = Number.isInteger(c.operationIndex) ? c.operationIndex : 0; c.chapter = Number.isInteger(c.chapter) ? c.chapter : 1; c.history = Array.isArray(c.history) ? c.history : [];
  c.legacy = Object.assign({ victories: 0, discoveries: 0, operations: 0 }, c.legacy || {});
  c.reputation = Object.assign({ concord: 0, choir: 0, syndicate: 0, helix: 0 }, c.reputation || {});
  c.saga = c.saga || { schemaVersion: 1, leviathanPhase: 0, finaleUnlocked: false, finaleComplete: false, choices: [] };
  c.saga.choices = Array.isArray(c.saga.choices) ? c.saga.choices : [];
  c.saga.leviathanPhase = Number(c.saga.leviathanPhase)||0;
  if (c.active && !c.active.bonus) {
    const def = OPS.find(x => x.id === c.active.template);
    if (def) { const t = total(g); c.active.bonus = { metric: def.bonusMetric, target: def.bonusBase, start: t[def.bonusMetric], progress: 0, reward: { ...def.bonusReward }, complete: false }; }
  }
  if (!c.active) offer(g);
  return c;
}
function urgency(g, op, c) {
  const t = total(g), last = c.history[0] && c.history[0].template;
  let score = 10;
  if (op.metric === 'explored') score += Math.max(0, 12 - t.explored) * 1.8;
  if (op.metric === 'colonies') score += Math.max(0, 5 - t.colonies) * 2.2;
  if (op.metric === 'kills') score += Math.min(10, (g.fleets || []).filter(f => f.hp > 0 && f.owner !== 'terran').length) * 1.2;
  if (op.metric === 'techs') score += Math.max(0, 5 - t.techs) * 1.5;
  if (op.metric === 'tradeRoutes') score += Math.max(0, 3 - t.tradeRoutes) * 2.5;
  if (op.metric === 'anomalies') score += Math.max(0, 3 - t.anomalies) * 2;
  if (op.metric === 'builds') score += Math.max(0, 5 - t.builds) * 1.7;
  if (last === op.id) score -= 18;
  const rep = c.reputation[op.reputation] || 0;
  score += Math.max(-4, Math.min(4, -rep * 0.08));
  return score;
}
function choose(g, c) {
  const ranked = OPS.map((op, i) => ({ op, i, score: urgency(g, op, c) }))
    .sort((a, b) => b.score - a.score || (((a.i + Number(g.seed || 0)) % OPS.length) - ((b.i + Number(g.seed || 0)) % OPS.length)));
  // Rotate among the strongest candidates so a single high-urgency category does not monopolize the campaign.
  const pool = ranked.slice(0, Math.min(3, ranked.length));
  const pick = pool[(c.operationIndex + Math.abs(Number(g.seed) || 0)) % pool.length];
  return pick.op;
}
function offer(g) {
  const c = g.campaign || ensure(g), op = choose(g, c), idx = c.operationIndex || 0;
  const stage = Math.floor(idx / OPS.length), target = op.base + Math.min(4, stage) * op.step;
  const t = total(g);
  c.active = {
    id: `${op.id}-${idx + 1}`, template: op.id, type: op.type, title: op.title, description: op.description,
    metric: op.metric, target, start: t[op.metric], progress: 0, status: 'active', offeredTurn: g.turn,
    reward: { ...op.reward }, reputation: op.reputation, consequence: op.consequence,
    bonus: { metric: op.bonusMetric, target: op.bonusBase + Math.min(2, stage), start: t[op.bonusMetric], progress: 0, reward: { ...op.bonusReward }, complete: false }
  };
  g.objective = `${op.title}: ${op.description}`;
  g.log = g.log || []; g.log.unshift({ t: Date.now(), turn: g.turn, text: `CAMPAIGN DIRECTOR: ${op.title}. ${op.description}`, kind: 'event' }); g.log = g.log.slice(0, 60);
  return c.active;
}
function pay(g, reward) {
  const crew=g.players||[],n=Math.max(1,crew.length);
  for (const [k,v] of Object.entries(reward||{})) {
    if(k==='research') { if(crew.length) crew.forEach(p=>{p.research=(p.research||0)+Math.ceil(v/n);}); else g.empire.research=(g.empire.research||0)+v; }
    else if(g.empire&&Object.prototype.hasOwnProperty.call(g.empire,k)) { g.empire[k]+=v; if(crew.length) crew.forEach(p=>{p.civ=p.civ||{};p.civ.resources=p.civ.resources||{};p.civ.resources[k]=(p.civ.resources[k]||0)+Math.floor(v/n);}); }
  }
}

function tick(g) {
  const c = ensure(g), m = c.active;
  if (!m || m.status !== 'active') return null;
  const now = total(g);
  m.progress = Math.max(0, now[m.metric] - m.start);
  if (m.bonus) {
    m.bonus.progress = Math.max(0, now[m.bonus.metric] - m.bonus.start);
    if (!m.bonus.complete && m.bonus.progress >= m.bonus.target) {
      m.bonus.complete = true; pay(g, m.bonus.reward);
      g.log.unshift({ t: Date.now(), turn: g.turn, text: `BONUS OBJECTIVE COMPLETE: ${m.title}. Additional supplies secured.`, kind: 'event' });
    }
  }
  if (m.progress < m.target) return null;
  m.status = 'complete'; m.completedTurn = g.turn; c.legacy.operations++;
  pay(g, m.reward);
  if (m.reputation) c.reputation[m.reputation] = (c.reputation[m.reputation] || 0) + 5;
  c.history.unshift({ id: m.id, template: m.template, title: m.title, type: m.type, completedTurn: g.turn, reward: { ...m.reward }, bonusComplete: !!(m.bonus && m.bonus.complete) });
  c.history = c.history.slice(0, 30);
  g.log.unshift({ t: Date.now(), turn: g.turn, text: `OPERATION COMPLETE: ${m.title}. ${m.consequence || 'The campaign advances.'}`, kind: 'event' }); g.log = g.log.slice(0, 60);
  g.fx = g.fx || []; g.fx.push({ id: ++g.fxSeq, type: 'banner', text: 'OPERATION COMPLETE', sub: m.title, color: '#6cf0bc' });
  c.operationIndex++; c.chapter = Math.floor(c.operationIndex / 4) + 1;
  c.nextOfferTurn = g.turn + 1;
  return m;
}
function advance(g) {
  const c = ensure(g);
  if (!c.active && (!c.nextOfferTurn || g.turn >= c.nextOfferTurn)) return offer(g);
  if (c.active && c.active.status === 'complete' && g.turn >= (c.nextOfferTurn || g.turn)) return offer(g);
  return null;
}
function sagaState(g,c){
  const chapter=(g.doom&&(g.doom.spawned||g.doom.defeated))?4:Math.max(1,Math.min(3,c.chapter||1));
  const acts=[
    {title:'ACT I · ECHOES IN THE DARK',brief:'The Kestrel beacon is not a distress call. Something is answering it.',objective:'Chart the Reach and establish a foothold.',metric:'explored',target:8},
    {title:'ACT II · THE HIVE ASCENDANT',brief:'The Choir has begun coordinating its nests around a single intelligence.',objective:'Break the Choir network and secure the frontier.',metric:'kills',target:8},
    {title:'ACT III · A FRACTURED CONCORD',brief:'The powers of the Reach must decide what survives the coming silence.',objective:'Build alliances and prepare the Descent Protocol.',metric:'reputation',target:20},
    {title:'ACT IV · DESCENT PROTOCOL',brief:'The Void Leviathan has crossed the threshold. The crew must survive its changing forms.',objective:g.doom&&g.doom.defeated?'Defeat confirmed. The Signal is silent.':'Destroy the Void Leviathan and end the Signal.',metric:'leviathan',target:3}
  ];
  const a=acts[chapter-1],t=total(g);let progress=0,status='active';
  if(chapter===1)progress=Math.min(a.target,t.explored);
  if(chapter===2)progress=Math.min(a.target,t.kills);
  if(chapter===3)progress=Math.min(a.target,Object.values(c.reputation).reduce((n,v)=>n+Math.max(0,v),0));
  if(chapter===4){progress=g.doom&&g.doom.defeated?3:(c.saga.leviathanPhase||0);if(g.doom&&g.doom.defeated)status='complete';else if(!(g.doom&&g.doom.spawned))status='awaiting_signal';}
  if(chapter<4&&c.operationIndex>=12)status='complete';
  return {act:chapter,title:a.title,brief:a.brief,objective:a.objective,progress,target:a.target,status,leviathanPhase:c.saga.leviathanPhase||0,finaleUnlocked:chapter>=4||!!(g.doom&&g.doom.spawned),finaleComplete:!!(g.doom&&g.doom.defeated)};
}
function observe(g){const c=ensure(g);const s=sagaState(g,c);if(s.act===4&&g.doom&&g.doom.spawned)c.saga.finaleUnlocked=true;if(g.doom&&g.doom.defeated)c.saga.finaleComplete=true;return s;}
function publicCampaign(g) {
  const c = ensure(g), m = c.active, saga=observe(g);
  return {
    id: c.id, chapter: c.chapter, completed: c.legacy.operations, saga,
    reputation: { ...c.reputation },
    active: m ? { id: m.id, type: m.type, title: m.title, description: m.description, target: m.target, progress: Math.min(m.target, m.progress || 0), status: m.status, reward: m.reward, bonus: m.bonus ? { target: m.bonus.target, progress: Math.min(m.bonus.target, m.bonus.progress || 0), complete: !!m.bonus.complete, reward: m.bonus.reward } : null } : null,
    recent: c.history.slice(0, 3)
  };
}
module.exports = { ensure, offer, tick, advance, publicCampaign, total, OPS, observe };
