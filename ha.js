'use strict';
/* STARFALL → Home Assistant light show.
   Uses the Home Assistant REST API (long-lived access token). The room lights follow the game's mood
   (calm / tense / combat / doom) and flash for big moments (explosions, colonies, tech, the Leviathan...). */
const E = require('./engine');

const MOODS = {
  calm: { rgb: [40, 90, 210], b: 26 }, tense: { rgb: [255, 150, 30], b: 42 }, combat: { rgb: [255, 45, 45], b: 62 },
  doom: { rgb: [210, 0, 35], b: 78 }, victory: { rgb: [70, 255, 160], b: 85 }, defeat: { rgb: [110, 0, 20], b: 12 }
};
const W = [255, 255, 255], CY = [90, 235, 255], GOLD = [255, 200, 60], PURPLE = [170, 110, 255], RED = [255, 30, 40], ORANGE = [255, 120, 20], GREEN = [70, 255, 150];
const EFFECTS = {
  flash: [{ rgb: W, b: 100, t: 0, wait: 120 }],
  boom: [{ rgb: W, b: 100, t: 0, wait: 90 }, { rgb: ORANGE, b: 90, t: .1, wait: 220 }],
  found: [{ rgb: CY, b: 88, t: .2, wait: 650 }, { rgb: GOLD, b: 80, t: .3, wait: 500 }],
  gold: [{ rgb: GOLD, b: 90, t: .2, wait: 450 }, { rgb: W, b: 95, t: 0, wait: 120 }, { rgb: GOLD, b: 80, t: .2, wait: 450 }],
  tech: [{ rgb: PURPLE, b: 85, t: .2, wait: 450 }, { rgb: W, b: 95, t: 0, wait: 130 }, { rgb: PURPLE, b: 80, t: .2, wait: 400 }],
  turn: [{ rgb: CY, b: 70, t: .3, wait: 500 }],
  roar: [{ rgb: RED, b: 95, t: .1, wait: 400 }, { rgb: RED, b: 20, t: .3, wait: 250 }, { rgb: RED, b: 95, t: .1, wait: 300 }],
  nemesis: [{ rgb: [255, 40, 170], b: 80, t: .2, wait: 450 }, { rgb: RED, b: 95, t: 0, wait: 250 }],
  surge: [{ rgb: PURPLE, b: 90, t: .3, wait: 400 }, { rgb: CY, b: 90, t: .3, wait: 400 }],
  good: [{ rgb: GREEN, b: 95, t: .15, wait: 700 }],
  bad: [{ rgb: RED, b: 60, t: .15, wait: 500 }, { rgb: RED, b: 8, t: .2, wait: 300 }],
  council: [{ rgb: GOLD, b: 55, t: .6, wait: 800 }, { rgb: GOLD, b: 85, t: .6, wait: 600 }],
  traitor: [{ rgb: [120, 255, 90], b: 40, t: .1, wait: 160 }, { rgb: [30, 90, 20], b: 12, t: .1, wait: 140 }, { rgb: [120, 255, 90], b: 55, t: .1, wait: 200 }],
  doom: Array.from({ length: 7 }, (_, i) => ({ rgb: RED, b: i % 2 ? 6 : 100, t: 0, wait: 190 })),
  victory: [GOLD, GREEN, CY, PURPLE, GOLD, GREEN].map(rgb => ({ rgb, b: 95, t: .4, wait: 700 }))
};
const MAP = {
  attack: f => f.crit && f.kind !== 'return' ? ['flash', 1] : null, destroy: f => f.big ? ['boom', 3] : ['flash', 1], found: () => ['found', 3], wonder: () => ['gold', 4],
  tech: () => ['tech', 3], achievement: () => ['gold', 2], levelup: () => ['gold', 1], turn: () => ['turn', 2], doom: () => ['doom', 5], roar: () => ['roar', 3],
  nemesis: () => ['nemesis', 4], surge: () => ['surge', 3], surgeEnd: f => [f.tier === 'fail' ? 'bad' : 'good', 3], surgehit: () => ['boom', 3], council: () => ['council', 2],
  traitor: () => ['traitor', 3], sabotage: () => ['traitor', 2], storm: () => ['flash', 1], pulse: () => ['roar', 2], victory: f => [f.type === 'defeat' ? 'bad' : 'victory', 5]
};

const st = { ok: null, error: '', mood: '', active: false, lastCall: 0, effectId: 0, prio: 0, effectUntil: 0, lastCombat: 0, lastFx: 0, calls: 0, chain: Promise.resolve() };
let cfg = { enabled: false, url: '', token: '', lights: [], color: true, intensity: .8 };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const base = () => (cfg.url || '').replace(/\/$/, '');

async function api(method, path, body, timeout = 4000) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(base() + path, { method, signal: ctl.signal, headers: { Authorization: 'Bearer ' + cfg.token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 401) throw Error('Home Assistant rejected the token (401).'); if (!res.ok) throw Error('Home Assistant returned ' + res.status);
    const text = await res.text(); try { return JSON.parse(text); } catch { return text; }
  } catch (e) { throw Error(e.name === 'AbortError' ? 'Home Assistant timed out' : e.message); } finally { clearTimeout(timer); }
}
function configure(c) { cfg = { ...cfg, ...c, lights: (Array.isArray(c.lights) ? c.lights : String(c.lights || '').split(',')).map(s => String(s).trim()).filter(s => /^light\./.test(s)) }; }
const ready = () => cfg.enabled && cfg.url && cfg.token && cfg.lights.length;

/* serialized, throttled light commands so Zigbee/WiFi bulbs aren't flooded */
function setLights(rgb, b, t = 0.5) {
  if (!ready()) return Promise.resolve();
  const data = { entity_id: cfg.lights, brightness_pct: Math.max(1, Math.min(100, Math.round(b * cfg.intensity))), transition: t };
  if (cfg.color !== false) data.rgb_color = rgb;
  st.chain = st.chain.then(async () => {
    const wait = 180 - (Date.now() - st.lastCall); if (wait > 0) await sleep(wait);
    try { await api('POST', '/api/services/light/turn_on', data); st.ok = true; st.error = ''; st.calls++; } catch (e) { st.ok = false; st.error = e.message; }
    st.lastCall = Date.now();
  });
  return st.chain;
}
const applyMood = (t = 1.5) => { const m = MOODS[st.mood] || MOODS.calm; return setLights(m.rgb, m.b, t); };

async function snapshot() { if (st.active || !ready()) return; try { await api('POST', '/api/services/scene/create', { scene_id: 'starfall_restore', snapshot_entities: cfg.lights }); st.active = true; st.ok = true; } catch (e) { st.ok = false; st.error = e.message; } }
async function restore() {
  if (!st.active) return; st.effectId++; st.active = false;
  try { await api('POST', '/api/services/scene/turn_on', { entity_id: 'scene.starfall_restore' }); } catch (e) { st.error = e.message; }
}
async function play(name, prio) {
  if (!ready() || cfg.effects === false) return; const now = Date.now();
  if (now < st.effectUntil && st.prio > prio) return;
  const steps = EFFECTS[name]; if (!steps) return; const id = ++st.effectId; st.prio = prio; st.effectUntil = now + steps.reduce((a, s) => a + s.wait, 0) + 400;
  for (const s of steps) { if (st.effectId !== id) return; await setLights(s.rgb, s.b, s.t); await sleep(s.wait); }
  if (st.effectId === id) { st.prio = 0; await applyMood(.8); }
}
function moodOf(g) {
  if (g.phase === 'victory') return 'victory'; if (g.phase === 'defeat') return 'defeat';
  if (g.doom.spawned && !g.doom.defeated) return 'doom';
  if (Date.now() - st.lastCombat < 9000 || g.fleets.some(f => f.owner !== 'terran' && f.owner !== 'helix' && f.hp > 0 && g.colonies.some(c => E.SF.dist(c, f) <= 3))) return 'combat';
  return !g.doom.spawned && g.doom.turn - g.turn <= 5 ? 'tense' : 'calm';
}
/* Called after every state emit: derives the mood and plays effects for new fx. */
async function feed(g) {
  if (!ready()) return;
  if (!st.active) { await snapshot(); st.mood = ''; }
  const fresh = g.fx.filter(f => f.id > st.lastFx); st.lastFx = g.fxSeq;
  if (fresh.some(f => f.type === 'attack' || f.type === 'destroy')) st.lastCombat = Date.now();
  const m = moodOf(g); if (m !== st.mood) { st.mood = m; if (Date.now() >= st.effectUntil) applyMood(2); }
  const picks = fresh.map(f => (MAP[f.type] ? MAP[f.type](f) : null)).filter(Boolean).sort((a, b) => b[1] - a[1]);
  if (picks.length) play(picks[0][0], picks[0][1]);
}
async function lights() { const all = await api('GET', '/api/states'); return all.filter(s => /^light\./.test(s.entity_id)).map(s => ({ id: s.entity_id, name: (s.attributes && s.attributes.friendly_name) || s.entity_id, state: s.state })).sort((a, b) => a.name.localeCompare(b.name)); }
async function test() {
  if (!cfg.url || !cfg.token) throw Error('Enter the Home Assistant URL and token first.'); if (!cfg.lights.length) throw Error('Pick at least one light.');
  const was = cfg.enabled; cfg.enabled = true; await api('GET', '/api/'); await snapshot();
  for (const [rgb, b] of [[CY, 80], [PURPLE, 90], [W, 100]]) { await setLights(rgb, b, .2); await sleep(450); }
  if (st.ok === false) { cfg.enabled = was; throw Error(st.error); }
  await restore(); cfg.enabled = was; return true;
}
const status = () => ({ ok: st.ok, error: st.error, mood: st.mood, active: st.active, calls: st.calls, enabled: !!cfg.enabled, lights: cfg.lights.length });
module.exports = { configure, feed, lights, test, restore, status, ready, MOODS, setLights, applyMood };
