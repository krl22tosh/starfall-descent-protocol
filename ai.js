'use strict';
/* STARFALL AI layer — talks to any OpenAI-compatible endpoint (Ollama, LiteLLM, ...).
   The model proposes; turn.js validates and applies. Nothing here can touch game numbers directly. */
const T = require('./turn');

const status = { ok: null, ms: 0, at: 0, error: '', thinking: false };

function stripThink(s) { return String(s || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim(); }
function extractJSON(text) {
  const s = stripThink(text).replace(/```json|```/gi, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}'); if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

async function request(settings, system, user, maxTokens = 500, timeoutMs = 40000) {
  if (!settings.enabled || !settings.baseUrl || !settings.model) return null;
  const t0 = Date.now(), ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const base = settings.baseUrl.replace(/\/$/, '');
    const q = /qwen3/i.test(settings.model) ? user + '\n/no_think' : user;
    const res = await fetch(base + '/chat/completions', {
      method: 'POST', signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', ...(settings.apiKey ? { Authorization: 'Bearer ' + settings.apiKey } : {}) },
      body: JSON.stringify({ model: settings.model, temperature: 0.85, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: q }] })
    });
    if (!res.ok) throw Error('AI server returned ' + res.status);
    const data = await res.json(), out = stripThink(data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content);
    status.ok = !!out; status.ms = Date.now() - t0; status.at = Date.now(); status.error = out ? '' : 'Empty reply'; return out || null;
  } catch (e) {
    status.ok = false; status.ms = Date.now() - t0; status.at = Date.now(); status.error = e.name === 'AbortError' ? 'Timed out' : e.message; return null;
  } finally { clearTimeout(timer); }
}

const DIRECTOR_SYSTEM = `You are the AI Director of STARFALL, a Civilization-style cooperative sci-fi strategy game. You secretly control the enemy powers and the story. Each call you plan ONE galactic turn.
Powers: "choir" (hive of xenomorphs, always hostile), "syndicate" (pirate clans, hostile until bribed), "helix" (cold technocrats, neutral unless provoked).
Return ONLY one JSON object, no prose, with exactly these keys:
{"headline": "<=60 chars, ALL CAPS TV banner",
 "narration": "2-3 vivid family-friendly sentences describing what the galaxy does this turn",
 "orders": [{"faction":"choir|syndicate|helix","doctrine":"hunt|raid|guard|expand","target":"colony id or null","say":"<=90 chars in-character taunt, or empty"}],
 "event": {"kind":"ion_storm|windfall|plague|rebellion|derelict|reinforce|signal_pulse|incident|none","faction":"choir|syndicate|helix","text":"<=160 chars"}}
Rules: be a smart, fair opponent. Pressure the weakest colony, split attention, escalate as the Leviathan countdown shrinks, but never be hopeless. Use "raid" to hit colonies, "hunt" to chase crew fleets, "guard" to hold, "expand" to build. Only use colony ids from the data. Hostile factions need hostile orders; helix stays "guard" unless its stance is hostile. Do not invent numbers, never decide what players do.`;

function sanitize(d, g) {
  if (!d || typeof d !== 'object') return null;
  const ids = new Set(g.colonies.map(c => c.id)), clean = s => String(s || '').replace(/[\r\n]+/g, ' ').trim();
  const out = { headline: clean(d.headline).slice(0, 80).toUpperCase(), narration: clean(d.narration).slice(0, 700), orders: [], event: null };
  (Array.isArray(d.orders) ? d.orders : []).forEach(o => {
    if (!o || !['choir', 'syndicate', 'helix'].includes(o.faction)) return;
    out.orders.push({ faction: o.faction, doctrine: T.DOCTRINES.includes(o.doctrine) ? o.doctrine : 'guard', target: ids.has(o.target) ? o.target : null, say: clean(o.say).slice(0, 120) });
  });
  if (d.event && T.EVENT_KINDS.includes(d.event.kind)) out.event = { kind: d.event.kind, faction: ['choir', 'syndicate', 'helix'].includes(d.event.faction) ? d.event.faction : 'choir', text: clean(d.event.text).slice(0, 200) };
  return out;
}

async function director(g, settings) {
  const raw = await request(settings, DIRECTOR_SYSTEM, JSON.stringify(T.aiContext(g)), 600, 45000);
  if (!raw) return null;
  const d = sanitize(extractJSON(raw), g);
  if (!d) { status.ok = false; status.error = 'Model did not return valid JSON'; return null; }
  return d;
}


const EMPIRE_FOCI = ['balanced','economy','research','military','diplomacy','exploration','logistics'];
let empirePlanInFlight = false;
const EMPIRE_SYSTEM = `You are the strategic council for independent STARFALL empires. Choose a useful long-term focus for each empire based only on its current state, agenda, rivals and campaign conditions. This is a strategy suggestion, not direct control of game rules. Return ONLY JSON: {"plans":[{"id":"exact empire id","focus":"balanced|economy|research|military|diplomacy|exploration|logistics","stance":"cautious|pragmatic|assertive","reason":"short reason"}]}. Include only supplied ids. Do not invent empires, resources, outcomes or numbers. Prefer coherent plans; do not change focus without a reason.`;
async function planEmpires(g, settings) {
  if (!settings.enabled || settings.empireAI !== 'hybrid' || !settings.baseUrl || !settings.empireModel || empirePlanInFlight) return null;
  const x = g.galaxy && g.galaxy.aiEmpires;
  const decisionInterval = Math.max(1, Number(settings.empireDecisionInterval) || 4);
  if (!x || (Number(x.lastLLMPlanTurn) || 0) > g.turn - decisionInterval) return null;
  const snapshotTurn = g.turn;
  const roster = (x.roster || []).map(e => ({ id:e.id, name:e.name, agenda:e.agenda, focus:e.focus || 'balanced', stance:e.stance || 'pragmatic', credits:e.credits, alloys:e.alloys, research:e.research, exploredSystems:e.exploredSystems, territory:e.territory, military:e.military, alliances:e.alliances?.length || 0, wars:e.wars?.length || 0 }));
  if (!roster.length) return null;
  empirePlanInFlight = true;
  x.lastLLMPlanTurn = snapshotTurn;
  try {
    const raw = await request({ ...settings, model: settings.empireModel }, EMPIRE_SYSTEM,
      JSON.stringify({ turn:snapshotTurn, galaxy:g.galaxy.name, playerCount:g.players?.length || 0, empires:roster }), 220,
      Math.max(2500, Math.min(9000, Number(settings.empireTimeoutMs) || 6500)));
    if (!raw) return null;
    // Do not apply a plan generated for a substantially older campaign state.
    if (!g.galaxy || g.galaxy.aiEmpires !== x || g.turn - snapshotTurn > decisionInterval) return null;
    const parsed = extractJSON(raw), allowed = new Set(roster.map(e => e.id));
    if (!parsed || !Array.isArray(parsed.plans)) { status.error = 'Empire planner returned invalid JSON'; return null; }
    const currentIds = new Set((x.roster || []).map(e => e.id));
    const clean = parsed.plans.filter(p => p && allowed.has(p.id) && currentIds.has(p.id) && EMPIRE_FOCI.includes(p.focus)).map(p => ({ id:p.id, focus:p.focus, stance:['cautious','pragmatic','assertive'].includes(p.stance) ? p.stance : 'pragmatic', reason:String(p.reason || '').replace(/[\r\n]+/g,' ').slice(0,140) }));
    if (!clean.length) return null;
    x.llmPlans = x.llmPlans || {};
    for (const p of clean) x.llmPlans[p.id] = { focus:p.focus, stance:p.stance, reason:p.reason, updatedTurn:snapshotTurn };
    status.empirePlanner = { lastTurn:snapshotTurn, planned:clean.length, model:settings.empireModel };
    return clean;
  } finally {
    empirePlanInFlight = false;
  }
}

let lastNarrate = 0;
async function narrate(g, settings, what, force) {
  if (!settings.enabled || !settings.aiNarrator || (!force && Date.now() - lastNarrate < 9000)) return null;
  lastNarrate = Date.now();
  const raw = await request(settings, 'You are the narrator of STARFALL, a cinematic sci-fi strategy game. Reply with 1-2 vivid, family-friendly sentences only. Never mention numbers or game mechanics, never decide what players do.', JSON.stringify({ campaign: g.name, turn: g.turn, moment: what, colonies: g.colonies.map(c => c.name) }), 140, 20000);
  return raw ? raw.replace(/[\r\n]+/g, ' ').slice(0, 400) : null;
}

const NARR_SYSTEM = `You are the voice of STARFALL, a cinematic sci-fi strategy game, narrating live like a gripping space documentary. You get a short list of what just happened.
Reply with ONLY the narration: 1-2 vivid sentences, at most 45 words, present tense, family-friendly. Use callsigns and place names exactly as given. Never include numbers, stats, game terms, quotation marks, emojis, or stage directions.`;
async function narrateBeats(g, settings, beats) {
  if (!settings.enabled || settings.aiNarrator === false || !beats.length) return null;
  const top = beats.slice().sort((a, b) => b.w - a.w).slice(0, 5).map(b => b.text);
  const raw = await request(settings, NARR_SYSTEM, JSON.stringify({ cycle: g.turn, cyclesUntilLeviathan: g.doom.spawned ? 0 : Math.max(0, g.doom.turn - g.turn), leviathanAwake: g.doom.spawned, colonies: g.colonies.map(c => c.name), captains: g.players.map(p => p.name), whatJustHappened: top }), 150, 25000);
  if (!raw) return null;
  const t = raw.replace(/["“”\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 360);
  return t.length > 12 ? t : null;
}
/* Optional local text-to-speech (any OpenAI-compatible /audio/speech endpoint, e.g. Kokoro-FastAPI). */
async function tts(settings, text) {
  if (!settings.ttsUrl) throw Error('No TTS server configured');
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 30000);
  try {
    const res = await fetch(settings.ttsUrl.replace(/\/$/, '') + '/audio/speech', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', ...(settings.ttsKey ? { Authorization: 'Bearer ' + settings.ttsKey } : {}) }, body: JSON.stringify({ model: settings.ttsModel || 'tts-1', voice: settings.ttsVoice || 'alloy', input: text, response_format: 'mp3' }) });
    if (!res.ok) throw Error('TTS server returned ' + res.status);
    return { buf: Buffer.from(await res.arrayBuffer()), type: res.headers.get('content-type') || 'audio/mpeg' };
  } finally { clearTimeout(timer); }
}

async function test(settings) {
  const r = await request({ ...settings, enabled: true }, 'Reply with exactly: STARFALL LINK ONLINE.', 'Connection test.', 30, 20000);
  return !!r;
}

module.exports = { director, planEmpires, narrate, narrateBeats, tts, test, status, request };
