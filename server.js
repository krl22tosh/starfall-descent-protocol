'use strict';
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const E = require('./engine');
const Directives = require('./directives');
const Crew = require('./crew');
const Training = require('./training');
const Telemetry = require('./telemetry');
const T = require('./turn');
const AI = require('./ai');
const HA = require('./ha');
const SG = require('./surge');
const Campaign = require('./campaign');
const Battle = require('./battle');
const Progression = require('./progression');
const Admin = require('./admin');
const Galaxy = require('./galaxy');
const Economy = require('./economy');
const Espionage = require('./espionage');
const Storylines = require('./storylines');
const Expansion = require('./expansion');
const LivingFrontier = require('./living_frontier');
const LivingWorlds = require('./living_worlds');
const Chronicle = require('./chronicle');
const MultiplayerCampaign = require('./multiplayer_campaign');
const Universe = require('./universe');
const Broadcast = require('./broadcast');

const RELEASE_VERSION = require('./package.json').version;
const PORT = process.env.PORT || 8080, DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const SAVE = path.join(DATA, 'campaign.json'), SETTINGS = path.join(DATA, 'ai-settings.json');
fs.mkdirSync(DATA, { recursive: true });
const app = express(), server = http.createServer(app), io = new Server(server, { cors: { origin: '*' } });
app.disable('x-powered-by');
// Safe HTTP response defaults. This deliberately does not change GM routes,
// authentication, or the existing trusted-LAN access model.
app.use(require('./http-security'));
// STARFALL GM access intentionally has no separate application token.
// The deployment should be kept on a trusted LAN/VPN; GM endpoints are open by design.
try { fs.unlinkSync(path.join(DATA, 'admin-token.txt')); } catch (_) {}

app.use(express.json({ limit: '256kb' }));
app.get('/api/universe', (req,res) => { const pid=String(req.query.playerId||''); res.set('Cache-Control','no-store').json(Universe.publicState(g,pid)); });

// Read-only broadcast interface for external spectator renderers and TV providers.
// It exposes the same public, fog-of-war-aware state as the shared TV surface;
// no player tokens, private missions, GM controls, or mutation routes are exposed.
app.get('/api/broadcast/state', (req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate')
      .set('Access-Control-Allow-Origin', '*')
      .json({ ok: true, game: 'STARFALL', version: RELEASE_VERSION, generatedAt: Date.now(), state: E.publicState(g, pubExtra()) });
  } catch (e) {
    res.status(500).json({ ok: false, error: 'Broadcast state unavailable' });
  }
});

// A DirectCastTV-compatible M3U entry. The actual live video is supplied by a
// separate renderer/encoder; STARFALL never pretends its JSON feed is a video stream.
app.get('/broadcast.m3u', (req, res) => {
  const streamUrl = Broadcast.normalizeHttpUrl(process.env.STARFALL_BROADCAST_STREAM_URL);
  if (!streamUrl) {
    return res.status(503).type('text/plain').send('STARFALL broadcast renderer is not configured. Set STARFALL_BROADCAST_STREAM_URL to the renderer HLS playlist URL, for example http://YOUR-STARFALL-HOST:8088/live/starfall/index.m3u8.');
  }
  const base = PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
  const playlist = Broadcast.buildM3u({ streamUrl, baseUrl: base });
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate').type('audio/x-mpegurl').send(playlist);
});

app.get('/broadcast-logo.svg', (req, res) => {
  res.type('image/svg+xml').send(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><radialGradient id="g"><stop stop-color="#173c70"/><stop offset="1" stop-color="#030712"/></radialGradient></defs><rect width="512" height="512" rx="72" fill="url(#g)"/><path d="M256 54 300 190 444 256 300 322 256 458 212 322 68 256 212 190Z" fill="none" stroke="#70e7ff" stroke-width="13"/><circle cx="256" cy="256" r="42" fill="#70e7ff"/><text x="256" y="400" fill="#fff" font-family="sans-serif" font-size="38" font-weight="700" text-anchor="middle">STARFALL</text></svg>`);
});

// 12.15.1: balance telemetry (directive completion, cache distribution, idle assets, cycle time, faults).
app.get('/api/telemetry', (req, res) => { try { res.set('Cache-Control', 'no-store').json(Telemetry.summary(g)); } catch (e) { res.status(500).json({ ok: false, error: e.message }); } });
app.get('/api/join-qr', async (req, res) => {
  try {
    const origin = PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
    const svg = await QRCode.toString(origin + '/mobile', { type: 'svg', width: 320, margin: 1, color: { dark: '#04101c', light: '#e9fbff' } });
    res.type('image/svg+xml').send(svg);
  } catch (e) { res.status(500).send('QR generation failed'); }
});
app.get('/api/join-url', (req, res) => res.json({ url: (PUBLIC_URL || `${req.protocol}://${req.get('host')}`) + '/mobile' }));
app.get('/api/radio-stations', async (req, res) => {
  try {
    const tag = String(req.query.tag || 'ambient').toLowerCase().replace(/[^a-z0-9 -]/g, '').slice(0, 32) || 'ambient';
    const url = 'https://de1.api.radio-browser.info/json/stations/bytag/' + encodeURIComponent(tag) + '?limit=30&hidebroken=true&order=clickcount&reverse=true';
    const response = await fetch(url, { headers: { 'User-Agent': 'STARFALL-Descent-Protocol/8.2.0' }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('Radio directory unavailable');
    const stations = (await response.json()).filter(x => /^https?:\/\//i.test(x.url_resolved || x.url || '')).slice(0, 30).map(x => ({ name: String(x.name || 'Radio station').slice(0, 90), url: x.url_resolved || x.url, bitrate: Number(x.bitrate) || 0, codec: String(x.codec || '').slice(0, 12) }));
    res.set('Cache-Control', 'public, max-age=300').json({ stations });
  } catch (_) { res.status(502).json({ error: 'Free radio directory is unavailable right now.' }); }
});
app.get('/api/app-qr', async (req, res) => {
  try { const origin = PUBLIC_URL || `${req.protocol}://${req.get('host')}`; const svg = await QRCode.toString(origin + '/get-android-app', { type: 'svg', width: 320, margin: 1, color: { dark: '#04101c', light: '#e9fbff' } }); res.type('image/svg+xml').send(svg); }
  catch (e) { res.status(500).send('App QR generation failed'); }
});
app.get('/app', (_, res) => res.sendFile(path.join(__dirname, 'public', 'app.html')));
// APK downloads (12.27.0): serve a locally dropped-in APK when one exists
// (public/ or dist/), otherwise say so honestly. These routes used to
// redirect to /app and /tv, which fed HTML to installers expecting an APK.
function serveApk(candidates, downloadName, label) {
  return (req, res) => {
    for (const rel of candidates) {
      const apk = path.join(__dirname, rel);
      if (fs.existsSync(apk)) return res.download(apk, downloadName);
    }
    res.status(404).type('text/plain').send(
      `STARFALL ${label} APK is not bundled with this server (version ${RELEASE_VERSION}).\n` +
      'Download it from GitHub: repo krl22tosh/starfall-descent-protocol -> Actions -> "Android APKs" -> latest run -> Artifacts.\n' +
      `Or build it and drop the file at ${candidates[0]} on the server, then reload this page.\n`);
  };
}
app.get('/get-android-app', serveApk(['public/starfall-android.apk', 'dist/starfall-android.apk'], 'STARFALL-Android.apk', 'Android'));
app.get('/get-android-tv-app', serveApk(['public/starfall-android-tv.apk', 'dist/starfall-android-tv.apk'], 'STARFALL-AndroidTV.apk', 'Android TV'));
const ttsCache = new Map();
app.get('/api/tts', async (req, res) => {
  const n = g.narr.find(x => x.id === +req.query.id); if (!n && req.query.id !== 'test') return res.status(404).end();
  if (aiSettings.ttsMode !== 'server' || !aiSettings.ttsUrl) return res.status(409).end();
  try {
    const key = n ? n.id : 'test'; let hit = ttsCache.get(key);
    if (!hit) { hit = await AI.tts(aiSettings, n ? n.text : 'Voice systems online. Welcome to the Reach, captain.'); ttsCache.set(key, hit); if (ttsCache.size > 24) ttsCache.delete(ttsCache.keys().next().value); }
    res.type(hit.type).send(hit.buf);
  } catch (e) { res.status(502).send(e.message); }
});
app.get('/healthz', (_, r) => r.set('Cache-Control', 'no-store').json({ ok: true, game: 'STARFALL', version: RELEASE_VERSION, release: 'The Living Cosmos · Convergence', gmApi: 'open' }));
app.get('/play', (_, r) => r.sendFile(path.join(__dirname, 'public', 'play.html')));
// Dedicated mobile-browser controller; shares authoritative player actions/state, not the TV UI.
app.get('/mobile', (_, r) => r.sendFile(path.join(__dirname, 'public', 'play.html')));
// Dedicated player entry point; keeps the captain console separate from GM tools.
app.get('/player', (_, r) => r.sendFile(path.join(__dirname, 'public', 'play.html')));
app.get('/gm', (_, r) => r.sendFile(path.join(__dirname, 'public', 'gm.html')));
app.get('/tv', (_, r) => r.sendFile(path.join(__dirname, 'public', 'index.html')));
// Browser-based television theatre, independently styled from the Android TV surface.
app.get('/browsertv', (_, r) => r.sendFile(path.join(__dirname, 'public', 'browsertv.html')));
app.use(express.static(path.join(__dirname, 'public')));

/* ───────────── persistence ───────────── */
function crewFromV1(raw) { return (raw.players || []).slice(0, 6).map(p => ({ id: p.id, token: p.privateToken, name: p.name, class: p.class, level: p.level || 1, xp: p.xp || 0 })); }
let g;
try {
  if (fs.existsSync(SAVE)) {
    const raw = JSON.parse(fs.readFileSync(SAVE, 'utf8'));
    if (raw.v === 2) { g = E.upgrade(raw); g.resolving = false; E.computeTerritory(g); E.computeVisible(g); }
    else { fs.copyFileSync(SAVE, SAVE.replace(/\.json$/, '.v1.bak.json')); g = E.createGame(null, crewFromV1(raw), { timer: Number(process.env.TURN_SECONDS) || 0 }); console.log('Upgraded a v1 campaign: crew carried over, old save backed up.'); }
  }
} catch (e) { console.error('Could not load save, starting fresh:', e.message); }
if (!g) g = E.createGame(null, [], { timer: Number(process.env.TURN_SECONDS) || 0 });
Galaxy.ensure(g);
Economy.ensure(g); Espionage.ensure(g); Storylines.ensure(g);
g.rts = { elapsed: 0, lastEconomyAt: Date.now(), lastAiAt: Date.now(), speed: 1, ...(g.rts || {}), enabled: false };
g.players.forEach(p => { p.ready = false; });
// Repair the captain flagship invariant on migration: it must have a valid map
// coordinate and remain a selectable owned unit. This is additive and preserves
// the campaign, player token, and every existing fleet.
g.players.forEach(p => {
  p.ready = false;
  let flagship = g.fleets.find(f => f.id === p.fleetId && f.playerId === p.id && f.owner === 'terran');
  const home = g.colonies.find(c => c.ownerPid === p.id) || g.colonies[0];
  if (!flagship) {
    const cls = E.CLASSES[p.class] || E.CLASSES.Vanguard;
    flagship = { id: 'f' + p.id, owner: 'terran', playerId: p.id, name: p.name, cls: p.class || 'Vanguard', type: cls.ship, q: home?.q ?? 1, r: home?.r ?? 1, hp: 1, maxHp: 1, shield: 0, maxShield: 0, atk: 1, move: 1, vision: 1, range: 1, mp: 0, ap: 2, fort: 0, cloak: 0, ev: 1, commander: { level: 1, xp: 0, points: 0, skills: {}, specialization: 'Vanguard', scars: [], commendations: [], rivalries: [], legend: 0, title: 'Commander' } };
    E.refreshFleet(g, flagship); flagship.hp = flagship.maxHp; flagship.shield = flagship.maxShield; flagship.mp = flagship.move; g.fleets.push(flagship);
    E.log(g, `${p.name}'s missing command ship has been reconstructed at ${home?.name || 'the home sector'}.`, 'sys');
  } else if (!E.SF.inMap(flagship.q, flagship.r)) {
    flagship.q = home?.q ?? 1; flagship.r = home?.r ?? 1; flagship.hp = Math.max(1, flagship.hp || Math.ceil(flagship.maxHp * .5));
    flagship.shield = Math.min(flagship.maxShield, flagship.shield || 0); flagship.mp = Math.max(0, flagship.mp || 0);
    E.log(g, `${p.name}'s command ship navigation lock was restored to ${home?.name || 'the home sector'}.`, 'sys');
  }
  p.fleetId = flagship.id;
  const selected = g.fleets.find(f => f.id === (p.activeFleetId || p.fleetId) && f.playerId === p.id && f.owner === 'terran' && f.hp > 0);
  p.activeFleetId = selected ? selected.id : flagship.id;
});

Expansion.ensure(g);
LivingFrontier.ensure(g);
LivingWorlds.ensure(g); Chronicle.ensure(g); MultiplayerCampaign.ensure(g); Universe.ensure(g);

const defaultSettings = () => ({ enabled: !!process.env.AI_BASE_URL, provider: 'ollama', baseUrl: process.env.AI_BASE_URL || '', apiKey: process.env.AI_API_KEY || '', model: process.env.AI_MODEL || 'llama3.2:3b', aiEnemies: true, aiNarrator: true, aiDirector: true, empireAI: 'hybrid', empireModel: 'llama3.2:3b', empireDecisionInterval: 4, empireTimeoutMs: 6500, visualAI: false, visionModel: 'moondream:v2', ttsUrl: process.env.TTS_URL || '', ttsModel: process.env.TTS_MODEL || 'kokoro', ttsVoice: process.env.TTS_VOICE || 'bm_george', ttsKey: process.env.TTS_API_KEY || '', ttsMode: process.env.TTS_URL ? 'server' : 'browser', audio: { music: true, sfx: true, voice: true, volume: 0.8 }, subwave: { enabled: false, url: '', volume: 0.7 }, ha: { enabled: !!process.env.HA_TOKEN, url: process.env.HA_URL || '', token: process.env.HA_TOKEN || '', lights: (process.env.HA_LIGHTS || '').split(',').map(x => x.trim()).filter(Boolean), color: true, intensity: 0.8, effects: true } });
let aiSettings = defaultSettings();
try { if (fs.existsSync(SETTINGS)) aiSettings = { ...aiSettings, ...JSON.parse(fs.readFileSync(SETTINGS, 'utf8')) }; } catch (e) { console.error('Bad ai-settings.json:', e.message); }
// 10.13 audio migration: narration is part of the default STARFALL experience.
// Preserve music/SFX volumes and provider settings, but restore voice narration if an
// older UI build persisted a muted/off state that made the narrator appear to vanish.
aiSettings.audio = { music: true, sfx: true, volume: 0.8, ...(aiSettings.audio || {}), voice: true };
if (aiSettings.ttsMode === 'off') aiSettings.ttsMode = 'browser';
aiSettings.aiNarrator = true;
const safeSettings = () => ({ ...aiSettings, apiKey: aiSettings.apiKey ? '••••••••' : '', hasApiKey: !!aiSettings.apiKey, ttsKey: aiSettings.ttsKey ? '••••••••' : '', hasTtsKey: !!aiSettings.ttsKey, ha: { ...aiSettings.ha, token: aiSettings.ha.token ? '••••••••' : '', hasToken: !!aiSettings.ha.token } });
HA.configure(aiSettings.ha);

let saveTimer = null;
function saveNow() {
  try {
    fs.writeFileSync(SAVE, JSON.stringify(g, (k, v) => (k[0] === '_' || k === 'surge' ? undefined : v)));
    fs.writeFileSync(SETTINGS, JSON.stringify(aiSettings, null, 2));
  } catch (e) { console.error('Save failed:', e.message); }
}
function pubExtra() { return { multiplayerCampaign: MultiplayerCampaign.publicState(g), livingWorlds: LivingWorlds.publicState(g), chronicle: Chronicle.publicState(g), livingFrontier: LivingFrontier.publicState(g), expansionByPlayer: Object.fromEntries(g.players.map(p => [p.id, Expansion.publicState(g, p.id)])), livingSystems: { economy: Economy.publicState(g, null), storylines: Storylines.publicState(g, null), espionageByPlayer: Object.fromEntries(g.players.map(p => [p.id, Espionage.publicFor(g, p.id)])), espionageMissions: (g.espionage?.missions || []).filter(m => m.status === 'active').map(m => ({ id:m.id, target:m.target, kind:m.kind, status:m.status, progress:m.progress, required:m.required })) }, ai: safeSettings(), aiStatus: { ...AI.status, enabled: aiSettings.enabled, model: aiSettings.model }, audio: { ...aiSettings.audio, ttsMode: aiSettings.ttsMode }, subwave: { ...(aiSettings.subwave || { enabled: false, url: '', volume: .7 }) }, ha: HA.status(), serverTime: Date.now() }; }
function emitSecrets() {
  for (const [, sock] of io.sockets.sockets) {
    const pid = sock.data.playerId; if (!pid) continue; const p = g.players.find(x => x.id === pid); if (!p || !p.mission) continue;
    const def = E.MISSIONS[p.mission.id], isT = !!(g.traitor && g.traitor.pid === pid);
    const payload = { mission: { title: def.title, desc: def.desc, goal: def.goal, progress: Math.min(def.goal, def.prog(p, g)), done: p.mission.done, failed: p.mission.failed }, traitor: g.opts.traitor ? { you: isT, exposed: !!(g.traitor && g.traitor.exposed), heat: isT ? g.traitor.heat : 0, usedThisTurn: isT && p.sabTurn === g.turn, objective:isT?g.traitor.objective:null, objectiveProgress:isT?g.traitor.objectiveProgress:0, objectiveGoal:isT?g.traitor.objectiveGoal:0, objectiveComplete:isT?g.traitor.objectiveComplete:false } : null, suspicionLeads:p.suspicions||{} };
    const h = JSON.stringify(payload); if (sock.data.lastSecret !== h) { sock.data.lastSecret = h; sock.emit('secret', payload); }
  }
}
function emit() {
  MultiplayerCampaign.tick(g);
  maybeNarr(); HA.feed(g).catch(() => { }); emitSecrets();
  if (!saveTimer) saveTimer = setTimeout(() => { saveTimer = null; saveNow(); }, 800);
  io.emit('state', E.publicState(g, pubExtra()));
}

function roamLeviathan() {
  if (!g || !g.doom?.spawned || g.doom?.defeated || g.phase !== 'play' || g.paused || g.resolving) return;
  const beast=g.fleets.find(f=>f.owner==='leviathan'&&f.hp>0); if(!beast) return;
  const targets=g.colonies.filter(c=>c.ownerPid||c.ownerFaction).sort((a,b)=>E.SF.dist(beast,a)-E.SF.dist(beast,b));
  if(!targets.length) return;
  const target=targets[0];
  const options=E.SF.neighbors(beast.q,beast.r).filter(t=>g.tiles[E.SF.key(t.q,t.r)]&&g.tiles[E.SF.key(t.q,t.r)].t!=='hole'&&!g.fleets.some(f=>f!==beast&&f.hp>0&&f.q===t.q&&f.r===t.r));
  options.sort((a,b)=>E.SF.dist(a,target)-E.SF.dist(b,target));
  const next=options[0]; if(!next) return;
  const from={q:beast.q,r:beast.r}; beast.q=next.q; beast.r=next.r;
  g.explored[E.SF.key(next.q,next.r)]=1;
  E.fx(g,'move',{id:beast.id,path:[from,{q:beast.q,r:beast.r}],owner:'leviathan',spectacle:true});
  E.fx(g,'banner',{text:'THE LEVIATHAN ROAMS',sub:'It moves beyond the rhythm of your command cycle.',color:'#ff3b5c',doom:true});
  E.log(g,'Long-range sensors track the Void Leviathan moving through the Reach. It does not wait for the next cycle.','combat');
  E.computeVisible(g); emit();
}
const leviathanRoamTimer=setInterval(roamLeviathan,15000); if(leviathanRoamTimer.unref)leviathanRoamTimer.unref();

// The economy advances in real time between command cycles. It is deliberately
// low-frequency and bounded so older homelab hardware is not burdened.
let economyLastAt=Date.now();
const economyTimer=setInterval(()=>{if(!g||g.phase!=='play'||g.paused)return;const now=Date.now(),dt=Math.min(10,(now-economyLastAt)/1000);economyLastAt=now;const spyEvents=Espionage.tick(g,dt);Economy.tick(g,dt);if(spyEvents.length){spyEvents.forEach(x=>{E.log(g,x.text,x.success?'diplo':'event');E.fx(g,'banner',{text:x.success?'COVERT OPERATION COMPLETE':'AGENT COMPROMISED',sub:x.text,color:x.success?'#63eaff':'#ff647f'});});}if(Math.floor((g.economy?.elapsed||0))%30<dt){emit();}else if(spyEvents.length)emit();},5000); if(economyTimer.unref)economyTimer.unref();

/* ───────────── turn flow ───────────── */
const allReady = () => g.players.length > 0 && g.players.every(p => !!p.ready);
function setDeadline() { g.timer.deadline = g.timer.secs > 0 ? Date.now() + g.timer.secs * 1000 : 0; }
async function resolveNow() {
  if (g.resolving || g.phase !== 'play' || g.paused) return;
  g.resolving = true;
  try {
    // The submitted turn resolves deterministically on the server. AI narration remains asynchronous
    // so the strategic cycle never waits for a remote language model.
    if (aiSettings.empireAI === 'hybrid' && aiSettings.enabled && (g.turn % Math.max(1, Number(aiSettings.empireDecisionInterval) || 4) === 0)) { AI.planEmpires(g, aiSettings).catch(err => console.warn('Optional empire LLM planner skipped:', err.message)); }
    const telemetryStart = Date.now(), telemetryIdle = (() => { try { return Telemetry.snapshotIdle(g); } catch (_) { return {}; } })();
    T.resolveTurn(g, null, { enemies: true, world: true, narr: false });
    // 12.10.0: each post-turn subsystem is isolated so one failure cannot skip the others or strand the crew.
    const post = [['campaign', () => { Campaign.tick(g); Campaign.advance(g); Campaign.observe(g); }], ['storylines', () => Storylines.tick(g)], ['expansion', () => Expansion.tick(g)], ['frontier', () => LivingFrontier.tick(g)], ['worlds', () => LivingWorlds.tick(g)], ['chronicle', () => Chronicle.tick(g)], ['visibility', () => E.computeVisible(g)]];
    for (const [name, fn] of post) { try { fn(); } catch (err) { console.error(`Post-turn ${name} failed:`, err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : err); E.log(g, `Subsystem fault in ${name}; the cycle continues.`, 'sys'); } }
    Telemetry.record(g, { ms: Date.now() - telemetryStart, idle: telemetryIdle });
  } catch (e) { console.error('Turn resolution failed:', e); g.players.forEach(p => { p.ready = false; }); E.log(g, 'Turn resolution failed; all captains have been returned to planning: ' + e.message, 'sys'); }
  g.resolving = false;
  const sk = T.surgeWanted(g); if (sk && SG.start(g, sk)) startSurgeLoop();
  emit();
}
let surgeTimer = null;
function startSurgeLoop() {
  if (surgeTimer) return; emit(); let n = 0;
  surgeTimer = setInterval(() => {
    const r = SG.tick(g);
    if (!r) { clearInterval(surgeTimer); surgeTimer = null; return; }
    if (r === 'done') { clearInterval(surgeTimer); surgeTimer = null; emit(); const id = g.surge.id; setTimeout(() => { if (g.surge && g.surge.id === id) { g.surge = null; emit(); } }, 7500); return; }
    if (++n % 2 === 0) io.emit('surgeTick', { id: g.surge.id, status: g.surge.status, progress: Math.round(g.surge.progress), per: g.surge.per, holders: g.surge.holders.size, challenge: SG.publicState(g.surge).challenge });
  }, 100);
}
// Turn-based simulation: nothing advances in the background. The world, rivals,
// production, logistics and hazards resolve only after every active player submits.
// This gives players time to inspect the map, plan orders and build a civilization.


/* Live AI narration: beats collected by the engine are batched, voiced by the model (or a fallback line), and queued for the TV. */
let narrPending = false, narrBusy = false, lastSpoken = 0;
function fallbackLine(beats) {
  const top = beats.slice().sort((a, b) => b.w - a.w), a = top[0], b = top.find(x => x !== a && x.w >= 5 && x.kind !== a.kind);
  return b ? `${a.text} ${b.text}` : a.text;
}
function maybeNarr() {
  if (narrPending || narrBusy || !g._beats || !g._beats.length) return;
  narrPending = true; const wait = Math.max(3200, 9500 - (Date.now() - lastSpoken));
  setTimeout(async () => {
    narrPending = false; if (narrBusy) return; const beats = (g._beats || []).splice(0); if (!beats.length) return;
    if (beats.every(b => b.w < 2)) return; narrBusy = true;
    try { let text = null; try { text = await AI.narrateBeats(g, aiSettings, beats); } catch (e) { /* fall back */ } E.say(g, text || fallbackLine(beats), 'live'); lastSpoken = Date.now(); }
    finally { narrBusy = false; emit(); }
  }, wait);
}
function restart(newMap, mode) {
  const crew = g.players.map(p => ({ id: p.id, token: p.token, name: p.name, class: p.class, civ: { name:p.civ?.name, profile:p.civ?.profile, government:p.civ?.government, policy:p.civ?.policy, resources:p.civ?.resources } }));
  const keep = { diff: g.diff, timer: g.timer.secs, mode: mode || g.mode, traitor: g.opts.traitor, multiGalaxy: (g.galaxy && g.galaxy.config && g.galaxy.config.multiGalaxy) ?? (g.universeMap ? g.universeMap.multi : true), shape: g.galaxy && g.galaxy.config && g.galaxy.config.shape }; if (!mode) keep.doomTurn = g.doom.turn;
  g = E.createGame(newMap ? null : g.seed, crew, keep); Expansion.ensure(g); LivingFrontier.ensure(g); LivingWorlds.ensure(g); Chronicle.ensure(g); MultiplayerCampaign.ensure(g); Universe.ensure(g); if(newMap) Galaxy.applyToGame(g,Galaxy.generate({seed:Date.now()%2147483646})); else Galaxy.ensure(g); setDeadline();
  E.log(g, g.mode === 'quick' ? 'A new QUICK PLAY campaign begins. The Signal wakes early.' : 'A new STARFALL campaign begins.', 'sys'); E.fx(g, 'banner', { text: g.mode === 'quick' ? 'QUICK PLAY' : 'NEW CAMPAIGN', sub: 'The Signal stirs once more.', color: '#63eaff' });
}

/* ───────────── Game Master / Home Assistant API (no STARFALL token) ───────────── */
app.get('/api/admin/galaxy/options', (req,res)=>res.json({maps:Galaxy.MAPS,forces:Galaxy.FORCES,victories:Galaxy.VICTORIES,events:Galaxy.EVENTS}));
app.post('/api/admin/galaxy/new', (req,res)=>{
  try {
    const cfg=Galaxy.config(req.body||{}), crew=g.players.map(p=>({id:p.id,token:p.token,name:p.name,class:p.class,civ:{name:p.civ?.name,profile:p.civ?.profile,government:p.civ?.government,policy:p.civ?.policy,resources:p.civ?.resources}}));
    saveNow();if(fs.existsSync(SAVE)){const backup=SAVE.replace(/\.json$/,'')+'.before-galaxy-'+Date.now()+'.json';fs.copyFileSync(SAVE,backup);}
    const next=E.createGame(cfg.seed,crew,{timer:g.timer?.secs||0,diff:g.diff||'normal',mode:'standard',multiGalaxy:cfg.multiGalaxy,shape:cfg.shape}); Expansion.ensure(next);
    Galaxy.applyToGame(next,Galaxy.generate(cfg));
    next.galaxy.config=cfg;next.galaxy.name=Galaxy.MAPS.find(m=>m.id===cfg.mapId)?.name||'The Uncharted Expanse';
    next.name=next.galaxy.name;next.galaxy.victories=cfg.sandbox?[]:cfg.victories;
    next.galaxy.events={nextTurn:5,history:[]};
    g=next;setDeadline();E.log(g,`NEW GALAXY: ${g.galaxy.name}. ${g.galaxy.systems.target} strategic systems · ${g.galaxy.systems.enemyEmpires} rival empires · ${g.galaxy.travel.interstellarGap}-sector interstellar gaps.`,'sys');
    E.fx(g,'banner',{text:'NEW GALAXY',sub:g.galaxy.name,color:'#63eaff'});emit();saveNow();res.json({ok:true,name:g.galaxy.name,seed:cfg.seed,players:g.players.length});
  } catch(e){res.status(400).json({ok:false,error:e.message});}
});
app.get('/api/admin/state', (req, res) => {
  const state = E.publicState(g, pubExtra());
  state.tiles = Admin.mapTiles(g);
  state.adminFleets = Admin.fleets(g);
  state.adminStrongholds = Admin.strongholds(g);
  state.admin = {
    playerCount: g.players.length,
    fleetCount: g.fleets.filter(f => f.hp > 0).length,
    colonyCount: g.colonies.length,
    beaconCount: (g.beacons || []).length,
    hostileCount: g.fleets.filter(f => f.owner !== 'terran' && f.hp > 0).length,
    mapExplored: Object.keys(g.explored || {}).length,
    mapTotal: Object.keys(g.tiles || {}).length,
    players: Admin.roster(g)
  };
  res.set('Cache-Control', 'no-store').json({ ok: true, state });
});
app.post('/api/admin/action', async (req, res) => {
  const action = String(req.body?.action || '');
  try {
    if (action === 'pause') g.paused = !g.paused;
    else if (action === 'resume') g.paused = false;
    else if (action === 'advance') await resolveNow();
    else if (action === 'galaxy_new') {
      const mapId = String(req.body?.text || '').trim();
      if (!Galaxy.MAPS.some(map => map.id === mapId)) throw new Error('Choose a valid pre-made galaxy scenario ID.');
      const cfg = Galaxy.config({ mapId });
      const crew = g.players.map(p => ({ id:p.id, token:p.token, name:p.name, class:p.class, civ:{ name:p.civ?.name, profile:p.civ?.profile, government:p.civ?.government, policy:p.civ?.policy, resources:p.civ?.resources } }));
      saveNow();
      if (fs.existsSync(SAVE)) fs.copyFileSync(SAVE, SAVE.replace(/\.json$/, '') + '.before-galaxy-' + Date.now() + '.json');
      const next = E.createGame(cfg.seed, crew, { timer:g.timer?.secs||0, diff:g.diff||'normal', mode:'standard', multiGalaxy:cfg.multiGalaxy, shape:cfg.shape });
      Expansion.ensure(next); Galaxy.applyToGame(next, Galaxy.generate(cfg));
      next.galaxy.config = cfg; next.galaxy.name = Galaxy.MAPS.find(m => m.id === cfg.mapId)?.name || 'The Uncharted Expanse';
      next.name = next.galaxy.name; next.galaxy.victories = cfg.sandbox ? [] : cfg.victories; next.galaxy.events = { nextTurn:5, history:[] };
      g = next; setDeadline(); E.log(g, `NEW GALAXY: ${g.galaxy.name}. ${g.galaxy.systems.target} strategic systems · ${g.galaxy.systems.enemyEmpires} rival empires.`, 'sys');
      E.fx(g, 'banner', { text:'NEW GALAXY', sub:g.galaxy.name, color:'#63eaff' });
    }
    else if (action === 'restart_same') restart(false);
    else if (action === 'restart_new') restart(true);
    else if (action === 'quick') restart(true, 'quick');
    else if (action === 'standard') restart(true, 'standard');
    else if (action === 'end') {
      g.phase = 'ended'; g.paused = true; g.victory = 'gm-ended';
      E.log(g, 'The Game Master ended this campaign.', 'gm');
      E.say(g, 'Campaign concluded by the Game Master.', 'live');
    } else if (action === 'difficulty') {
      const difficulty = String(req.body?.text || ''); if (!E.DIFF[difficulty]) throw new Error('Unknown difficulty.'); g.diff = difficulty;
      E.log(g, `Game Master set difficulty to ${difficulty}.`, 'gm');
    } else if (action === 'doom') {
      const turn = Number.parseInt(req.body?.text, 10); if (!Number.isInteger(turn) || turn < g.turn || turn > 99) throw new Error('Doom turn must be between the current turn and 99.'); g.doom.turn = turn;
      E.log(g, `The Signal will awaken on turn ${turn}.`, 'gm');
    } else if (action === 'timer') {
      g.timer.secs = Math.max(0, Math.min(900, Number.parseInt(req.body?.text, 10) || 0)); setDeadline();
    } else if (action === 'traitor') {
      g.opts.traitor = !g.opts.traitor; E.log(g, g.opts.traitor ? 'Traitor mode enabled by the Game Master.' : 'Traitor mode disabled by the Game Master.', 'gm');
    } else if (action === 'surge') {
      const variant = [...SG.VARIANTS,'mash','hold','sync','relay','salvage'].includes(req.body?.text) ? req.body.text : undefined;
      const kind = g.fleets.some(f => f.owner === 'leviathan' && f.hp > 0) ? 'lance' : 'bulwark'; if (SG.start(g, kind, { variant })) startSurgeLoop();
    } else if (action === 'leviathan') {
      if (!g.doom.spawned) T.spawnLeviathan(g);
    } else if (action === 'spawn') {
      const faction = ['choir','syndicate','helix'].includes(req.body?.text) ? req.body.text : 'choir';
      const base = g.strongholds.find(x => x.faction === faction) || g.colonies[0]; const spot = base ? SFring(base)[0] : null;
      if (!spot) throw new Error('No safe deployment tile is available near that faction.');
      const unit = E.makeUnit(g, faction, faction === 'choir' ? 'drone' : faction === 'syndicate' ? 'raider' : 'patrol', spot.q, spot.r);
      g.fleets.push(unit); E.fx(g, 'spawn', { q: unit.q, r: unit.r, owner: faction, id: unit.id }); E.log(g, `The GM deploys a ${unit.name}.`, 'gm');
    } else if (action === 'scene') {
      E.say(g, String(req.body?.text || '').slice(0, 420), 'live');
    } else if (action === 'grant') {
      const e = g.empire; e.credits += 300; e.alloys += 150; e.crystals += 60; e.food += 80; e.influence += 30; E.addResearch(g, 60);
      E.log(g, 'The GM airdrops a supply cache.', 'gm');
    } else if (action === 'set_objective') {
      g.objective = String(req.body?.text || '').slice(0, 300);
      E.log(g, 'Mission objective updated by the Game Master.', 'gm');
    } else throw new Error('Unsupported administrator action.');
    E.computeVisible(g); emit(); saveNow();
    res.json({ ok: true, phase: g.phase, turn: g.turn, paused: g.paused });
  } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
});
app.post('/api/admin/players/:id/kick', (req,res)=>{
  const id=String(req.params.id||''), player=g.players.find(p=>p.id===id);
  if(!player)return res.status(404).json({ok:false,error:'Player not found.'});
  const minutes=Math.max(1,Math.min(1440,Number(req.body?.minutes)||30)); kickedPlayers.set(id,Date.now()+minutes*60000);
  for(const [sid,sock] of io.sockets.sockets) if(sock.data.playerId===id){sock.emit('gm:kicked',{reason:String(req.body?.reason||'Removed by the Game Master')});sock.disconnect(true);}
  E.log(g,`${player.name} was kicked by the Game Master for ${minutes} minutes. Their civilization was preserved.`,'gm');emit();saveNow();res.json({ok:true,name:player.name,minutes});
});
app.post('/api/admin/players/:id/reconnect', (req,res)=>{const id=String(req.params.id||'');kickedPlayers.delete(id);res.json({ok:true});});
app.post('/api/admin/wipe', (req,res)=>{
  try{saveNow();if(fs.existsSync(SAVE))fs.copyFileSync(SAVE,SAVE.replace(/\.json$/,'')+'.before-wipe-'+Date.now()+'.json');
    const seed=Number(req.body?.seed)||Date.now()%2147483646;g=E.createGame(seed,[],{timer:g.timer?.secs||0,diff:g.diff||'normal',mode:'standard',multiGalaxy:true});Expansion.ensure(g);LivingFrontier.ensure(g);LivingWorlds.ensure(g);Chronicle.ensure(g);MultiplayerCampaign.ensure(g);Universe.ensure(g);const cfg=Galaxy.config({seed});Galaxy.applyToGame(g,Galaxy.generate(cfg));g.galaxy.config=cfg;g.galaxy.name='The Uncharted Expanse';g.name=g.galaxy.name;g.galaxy.events={nextTurn:5,history:[]};kickedPlayers.clear();setDeadline();E.log(g,'THE GALAXY HAS BEEN WIPED. A new empty campaign awaits its first civilization.','gm');emit();saveNow();res.json({ok:true,players:0,seed});
  }catch(e){res.status(400).json({ok:false,error:e.message});}
});

app.delete('/api/admin/players/:id', (req, res) => {
  const id = String(req.params.id || '');
  const player = Admin.removePlayer(g, id, E);
  if (!player) return res.status(404).json({ ok: false, error: 'Player not found.' });
  for (const [, sock] of io.sockets.sockets) if (sock.data.playerId === id) sock.data.playerId = null;
  emit(); saveNow();
  res.json({ ok: true, removed: id, name: player.name });
});

/* ───────────── sockets ───────────── */
const curTimes = new Map();
const kickedPlayers = new Map();
io.on('connection', socket => {
  socket.emit('state', E.publicState(g, pubExtra()));
  socket.on('join', ({ name, cls, civ, mode } = {}, cb) => {
    if (g.phase !== 'play') { cb && cb({ ok: false, error: 'This campaign has ended. The Game Master must start a new campaign.' }); return; }
    try {
      // 12.25 First Voyage: the first captain joining a fresh campaign may
      // choose Quick Play at join instead of needing the GM console. The
      // choice is honored only before anyone has joined / cycle 1, so it can
      // never restart a campaign other captains are already playing.
      const wantMode = mode === 'quick' ? 'quick' : mode === 'standard' ? 'standard' : null;
      if (wantMode && wantMode !== g.mode && g.players.length === 0 && g.turn === 1 && !g.colonies.some(c => c.ownerPid)) restart(true, wantMode);
      const lateJoin = g.players.length > 0 || g.turn > 1; const p = E.addPlayer(g, String(name || 'Crew'), cls, { civ: { name:String(civ?.name||'').slice(0,48), profile: civ||{} }, frontierJoin: lateJoin }); MultiplayerCampaign.onPlayerJoin(g,p,{lateJoin}); E.computeVisible(g); socket.data.playerId = p.id; emit(); cb && cb({ ok: true, id: p.id, token: p.token, lateJoin, mode: g.mode, frontierRegionId:p.frontierRegionId||null, campaign:MultiplayerCampaign.publicState(g) }); }
    catch (e) { cb && cb({ ok: false, error: e.message }); }
  });
  socket.on('identify', ({ id, token } = {}, cb) => {
    const until = kickedPlayers.get(String(id));
    if (until && until > Date.now()) { cb && cb({ ok:false, error:'You were temporarily removed by the Game Master.' }); return; }
    if (until) kickedPlayers.delete(String(id));
    const p = g.players.find(x => x.id === id);
    if (p && p.token === token) { socket.data.playerId = p.id; cb && cb({ ok: true }); socket.data.lastSecret = null; emitSecrets(); } else cb && cb({ ok: false });
  });
  socket.on('action', async (msg = {}, cb) => {
    if (g.phase !== 'play') { cb && cb({ ok: false, error: 'This campaign has ended.' }); return; }
    const p = g.players.find(x => x.id === socket.data.playerId);
    if (!p) { cb && cb({ ok: false, error: 'Join the crew first.' }); return; }
    try {
      const res = E.act(g, p, String(msg.type || ''), msg) || {};
      try { const H = { log: E.log, fx: E.fx, gainXp: E.gainXp, explore: E.explore }; Directives.check(g, p, H); Crew.check(g, H); Training.check(g, p, H); } catch (err) { console.error('Directive check failed:', err && err.message); }
      E.checkMissions(g); Campaign.tick(g); Campaign.observe(g); emit(); cb && cb({ ok: true, secret: res.secret, refunded: res.refunded, queue: res.queue, loot: res.loot });
      // Turn-based: players plan freely until they explicitly end their turn.
    } catch (e) { cb && cb({ ok: false, error: e.message }); }
  });
  socket.on('endTurn', async (_msg = {}, cb) => {
    const p = g.players.find(x => x.id === socket.data.playerId);
    if (!p) { cb && cb({ ok: false, error: 'Join the crew first.' }); return; }
    if (g.phase !== 'play') { cb && cb({ ok: false, error: 'This campaign has ended.' }); return; }
    if (g.paused) { cb && cb({ ok: false, error: 'The Game Master has paused the campaign.' }); return; }
    if (g.resolving) { cb && cb({ ok: false, error: 'The galaxy is resolving the previous turn.' }); return; }
    if (p.ready) { cb && cb({ ok: false, error: 'Your turn is already submitted.' }); return; }
    p.ready = true;
    const waiting = g.players.filter(x => !x.ready).map(x => x.name);
    emit();
    cb && cb({ ok: true, waiting });
    if (allReady()) await resolveNow();
  });

  socket.on('universe:action', (request = {}, cb) => {
    const pid=socket.data.playerId;if(!pid){cb&&cb({ok:false,error:'Join the crew first.'});return;}
    try{const result=Universe.action(g,pid,request);emit();saveNow();cb&&cb({ok:true,...result});}
    catch(e){cb&&cb({ok:false,error:e.message});}
  });
  socket.on('starfall:action', (request = {}, cb) => {
    const pid=socket.data.playerId;if(!pid){cb&&cb({ok:false,error:'Join the crew first.'});return;}
    try{const result=Expansion.action(g,pid,request);emit();saveNow();cb&&cb({ok:true,...result});}
    catch(e){cb&&cb({ok:false,error:e.message});}
  });
  socket.on('espionage:launch', (request = {}, cb) => {
    const pid=socket.data.playerId;if(!pid){cb&&cb({ok:false,error:'Join the crew first.'});return;}
    try{const mission=Espionage.launch(g,pid,String(request.target||''),String(request.kind||''));emit();saveNow();cb&&cb({ok:true,mission});}
    catch(e){cb&&cb({ok:false,error:e.message});}
  });
  socket.on('frontier:contact', (request = {}, cb) => {
    const pid=socket.data.playerId;if(!pid){cb&&cb({ok:false,error:'Join the crew first.'});return;}
    try{const result=LivingFrontier.firstContact(g,pid,String(request.civilizationId||''),String(request.approach||'science'));emit();saveNow();cb&&cb({ok:true,...result});}
    catch(e){cb&&cb({ok:false,error:e.message});}
  });
  socket.on('frontier:mercenary', (request = {}, cb) => {
    const pid=socket.data.playerId;if(!pid){cb&&cb({ok:false,error:'Join the crew first.'});return;}
    try{const result=LivingFrontier.hireMercenary(g,pid,String(request.offerId||''));emit();saveNow();cb&&cb({ok:true,...result});}
    catch(e){cb&&cb({ok:false,error:e.message});}
  });
  socket.on('frontier:great-work', (request = {}, cb) => {
    const pid=socket.data.playerId;if(!pid){cb&&cb({ok:false,error:'Join the crew first.'});return;}
    try{const work=LivingFrontier.startWork(g,pid,String(request.workId||''));emit();saveNow();cb&&cb({ok:true,work});}
    catch(e){cb&&cb({ok:false,error:e.message});}
  });
  socket.on('world:policy', (request = {}, cb) => {
    const pid=socket.data.playerId;if(!pid){cb&&cb({ok:false,error:'Join the crew first.'});return;}
    try{const planet=LivingWorlds.setPolicy(g,pid,String(request.colonyId||''),String(request.policy||''));Chronicle.add(g,`Planetary policy changed to ${request.policy} on ${planet.colonyId}.`,'policy',{pid});emit();saveNow();cb&&cb({ok:true,planet});}
    catch(e){cb&&cb({ok:false,error:e.message});}
  });
  socket.on('chronicle:decision', (request = {}, cb) => {
    const pid=socket.data.playerId;if(!pid){cb&&cb({ok:false,error:'Join the crew first.'});return;}
    try{const result=Chronicle.choose(g,pid,String(request.choice||''));emit();saveNow();cb&&cb({ok:true,...result});}
    catch(e){cb&&cb({ok:false,error:e.message});}
  });
  socket.on('story:choose', (request = {}, cb) => {
    const pid=socket.data.playerId;if(!pid){cb&&cb({ok:false,error:'Join the crew first.'});return;}
    try{const result=Storylines.choose(g,pid,String(request.arc||''),String(request.choice||''));E.log(g,`Story decision: ${result.choice}.`,'event');E.fx(g,'banner',{text:result.complete?'STORY CHAPTER COMPLETE':'DECISION RECORDED',sub:result.choice,color:'#c9a7ff'});emit();saveNow();cb&&cb({ok:true,...result});}
    catch(e){cb&&cb({ok:false,error:e.message});}
  });

  socket.on('captain:upgrade', (request = {}, cb) => {
    const pid=socket.data.playerId;
    if(!pid){cb&&cb({ok:false,error:'Join the crew first.'});return;}
    try{let captain;if(request.type==='train')captain=Progression.train(g,pid,String(request.skill||''));else if(request.type==='craft')captain=Progression.craft(g,pid,String(request.item||''));else if(request.type==='equip')captain=Progression.equip(g,pid,request.item===null?null:String(request.item||''));else throw Error('Unknown captain upgrade.');emit();cb&&cb({ok:true,captain});}
    catch(e){cb&&cb({ok:false,error:e.message});}
  });
  socket.on('battle:request', ({ fleetId } = {}, cb) => {
    const pid = socket.data.playerId;
    if (!pid) { cb && cb({ ok: false, error: 'Join the crew first.' }); return; }
    try { const b = Battle.start(g, pid, String(fleetId || '')); emit(); cb && cb({ ok: true, battle: Battle.publicBattle(b) }); }
    catch (e) { cb && cb({ ok: false, error: e.message }); }
  });
  socket.on('battle:command', (cmd = {}, cb) => {
    const pid = socket.data.playerId;
    if (!pid) { cb && cb({ ok: false, error: 'Join the crew first.' }); return; }
    try { const b = Battle.command(g, pid, cmd); Campaign.tick(g); emit(); cb && cb({ ok: true, battle: Battle.publicBattle(b) }); }
    catch (e) { cb && cb({ ok: false, error: e.message }); }
  });
  socket.on('battle:retreat', (d = {}, cb) => {
    const pid = socket.data.playerId, b = g.battle;
    if (!pid || !b || b.status !== 'active') { cb && cb({ ok: false, error: 'No active battle.' }); return; }
    const u = b.units.find(x => x.ownerPid === pid && x.side === 'crew' && x.hp > 0);
    if (!u) { cb && cb({ ok: false, error: 'No active ship in this encounter.' }); return; }
    b.status = 'complete'; b.phase = 'complete'; b.result = 'retreat'; b.log.unshift('Crew ordered a tactical retreat.');
    emit(); cb && cb({ ok: true });
  });

  socket.on('mg', ({ t, choice } = {}) => { const pid = socket.data.playerId; if (!pid) return; if (t === 'tap') SG.tap(g, pid); else if (t === 'choose') SG.choose(g,pid,String(choice||'')); else if (t === 'hold') SG.hold(g, pid, true); else if (t === 'release') SG.hold(g, pid, false); });
  socket.on('ha_save', async (d = {}, cb) => {
    const old = aiSettings.ha;
    aiSettings.ha = { ...old, enabled: !!d.enabled, url: String(d.url || '').trim().replace(/\/$/, ''), token: d.token && d.token !== '••••••••' ? String(d.token).trim() : old.token, lights: (Array.isArray(d.lights) ? d.lights : String(d.lights || '').split(',')).map(x => String(x).trim()).filter(x => /^light\./.test(x)), color: d.color !== false, intensity: Math.max(.1, Math.min(1, Number(d.intensity) || .8)), effects: d.effects !== false };
    if (old.enabled && !aiSettings.ha.enabled) await HA.restore(); HA.configure(aiSettings.ha); saveNow(); emit();
    cb && cb({ ok: true });
  });
  socket.on('ha_lights', async (d = {}, cb) => {
    try { if (d.url) HA.configure({ ...aiSettings.ha, url: String(d.url).trim(), token: d.token && d.token !== '••••••••' ? String(d.token).trim() : aiSettings.ha.token }); const list = await HA.lights(); HA.configure(aiSettings.ha); cb && cb({ ok: true, lights: list }); }
    catch (e) { HA.configure(aiSettings.ha); cb && cb({ ok: false, error: e.message }); }
  });
  socket.on('ha_test', async (d = {}, cb) => {
    try { HA.configure({ ...aiSettings.ha, url: String(d.url || aiSettings.ha.url).trim().replace(/\/$/, ''), token: d.token && d.token !== '••••••••' ? String(d.token).trim() : aiSettings.ha.token, lights: d.lights || aiSettings.ha.lights }); await HA.test(); HA.configure(aiSettings.ha); cb && cb({ ok: true, message: 'Lights responded. The show is ready — enable it and save.' }); }
    catch (e) { HA.configure(aiSettings.ha); cb && cb({ ok: false, error: e.message }); }
  });
  socket.on('ping', ({ q, r } = {}) => {
    const pid = socket.data.playerId; if (!pid || !Number.isInteger(q) || !Number.isInteger(r) || !E.SF.inMap(q, r)) return;
    const now = Date.now(); if (now - (curTimes.get('ping' + pid) || 0) < 1500) return; curTimes.set('ping' + pid, now);
    const p = g.players.find(x => x.id === pid); if (p) io.emit('ping', { pid, q, r, name: p.name, color: p.color });
  });
  socket.on('cursor', ({ q, r } = {}) => {
    const pid = socket.data.playerId; if (!pid || !Number.isInteger(q) || !Number.isInteger(r)) return;
    const now = Date.now(); if (now - (curTimes.get(pid) || 0) < 120) return; curTimes.set(pid, now);
    const p = g.players.find(x => x.id === pid); if (p) socket.broadcast.emit('cursor', { pid, q, r, name: p.name, color: p.color });
  });

  /* GM console */
  socket.on('settings', async (d = {}, cb) => {
    aiSettings = { ...aiSettings, enabled: !!d.enabled, provider: d.provider === 'litellm' ? 'litellm' : 'ollama', baseUrl: String(d.baseUrl || '').trim().replace(/\/$/, ''), apiKey: d.apiKey === '••••••••' ? aiSettings.apiKey : String(d.apiKey || ''), model: String(d.model || '').trim(), aiEnemies: d.aiEnemies !== false, aiNarrator: d.aiNarrator !== false, aiDirector: d.aiDirector !== false, empireAI: ['off','deterministic','hybrid'].includes(d.empireAI) ? d.empireAI : 'hybrid', empireModel: String(d.empireModel || 'llama3.2:3b').trim(), empireDecisionInterval: Math.max(1, Math.min(12, Number(d.empireDecisionInterval) || 4)), empireTimeoutMs: Math.max(2500, Math.min(9000, Number(d.empireTimeoutMs) || 6500)), visualAI: !!d.visualAI, visionModel: String(d.visionModel || 'moondream:v2').trim(), ttsMode: ['browser', 'native', 'server', 'off'].includes(d.ttsMode) ? d.ttsMode : 'browser', ttsUrl: String(d.ttsUrl || '').trim().replace(/\/$/, ''), ttsModel: String(d.ttsModel || '').trim(), ttsVoice: String(d.ttsVoice || '').trim(), ttsKey: d.ttsKey === '••••••••' ? aiSettings.ttsKey : String(d.ttsKey || '') };
    saveNow(); const ok = await AI.test(aiSettings); emit();
    cb && cb({ ok: true, connected: ok, message: ok ? 'AI endpoint responded — the Director is online.' : 'Settings saved, but the AI test failed: ' + (AI.status.error || 'no reply') + '. The local director will be used.' });
  });
  socket.on('gm', async ({ type, text, url, enabled, volume } = {}, cb) => {
    if (type === 'host') { cb && cb({ ok: true }); return; }
    try {
      if (type === 'subwave') {
        const streamUrl = String(url || '').trim(), vol = Math.max(0, Math.min(1, Number(volume ?? .7)));
        if (enabled) { let u; try { u = new URL(streamUrl); } catch (_) { throw Error('Enter a valid SUB/WAVE stream URL.'); } if (!['http:', 'https:'].includes(u.protocol)) throw Error('SUB/WAVE must use an HTTP or HTTPS stream URL.'); }
        aiSettings.subwave = { enabled: !!enabled, url: streamUrl, volume: vol }; saveNow(); emit(); cb && cb({ ok: true }); return;
      }
      if (type === 'advance') { await resolveNow(); }
      else if (type === 'pause') { g.paused = !g.paused; E.log(g, g.paused ? 'Game paused by the GM.' : 'Game resumed.', 'sys'); }
      else if (type === 'reset') restart(false);
      else if (type === 'quick') restart(true, 'quick');
      else if (type === 'standard') restart(true, 'standard');
      else if (type === 'traitor') { g.opts.traitor = !g.opts.traitor; E.log(g, g.opts.traitor ? 'Traitor mode enabled. A traitor will be chosen at the next cycle.' : 'Traitor mode disabled.', 'gm'); }
      else if (type === 'surge') { const kind = g.fleets.some(f => f.owner === 'leviathan' && f.hp > 0) ? 'lance' : 'bulwark'; if (SG.start(g, kind, { variant: [...SG.VARIANTS,'mash','hold','sync','relay','salvage'].includes(text) ? text : undefined })) startSurgeLoop(); }
      else if (type === 'newmap') restart(true);
      else if (type === 'scene') { E.say(g, String(text || '').slice(0, 420), 'live'); }
      else if (type === 'objective') { g.objective = String(text || '').slice(0, 300); E.log(g, 'Mission objective updated.', 'gm'); }
      else if (type === 'narrate') { const t = await AI.narrate(g, aiSettings, String(text || 'The crew surveys the Reach.'), true); if (t || text) E.say(g, t || String(text).slice(0, 420), 'live'); }
      else if (type === 'difficulty') { if (E.DIFF[text]) { g.diff = text; E.log(g, `Difficulty set to ${text}.`, 'gm'); } }
      else if (type === 'doom') { const n = parseInt(text, 10); if (n >= g.turn && n <= 99) { g.doom.turn = n; E.log(g, `The Signal now awakens on turn ${n}.`, 'gm'); } }
      else if (type === 'timer') { g.timer.secs = Math.max(0, Math.min(900, parseInt(text, 10) || 0)); setDeadline(); }
      else if (type === 'leviathan') { if (!g.doom.spawned) T.spawnLeviathan(g); }
      else if (type === 'spawn') {
        const fid = ['choir', 'syndicate', 'helix'].includes(text) ? text : 'choir', bases = g.strongholds.filter(s => s.faction === fid);
        const near = (bases[0] || g.colonies[0]); const spots = near ? SFring(near) : []; const spot = spots[0];
        if (spot) { const u = E.makeUnit(g, fid, fid === 'choir' ? 'drone' : fid === 'syndicate' ? 'raider' : 'patrol', spot.q, spot.r); g.fleets.push(u); E.fx(g, 'spawn', { q: u.q, r: u.r, owner: fid, id: u.id }); E.log(g, `The GM deploys a ${u.name}.`, 'gm'); }
      }
      else if (type === 'audio') { const a = aiSettings.audio, v = String(text || ''); if (v === 'music') a.music = !a.music; else if (v === 'sfx') a.sfx = !a.sfx; else if (v === 'voice') a.voice = !a.voice; else if (v === 'up') a.volume = Math.min(1, +(a.volume + .1).toFixed(2)); else if (v === 'down') a.volume = Math.max(0, +(a.volume - .1).toFixed(2)); saveNow(); }
      else if (type === 'grant') { const e = g.empire; e.credits += 300; e.alloys += 150; e.crystals += 60; e.food += 80; e.influence += 30; E.addResearch(g, 60); E.log(g, 'The GM airdrops a supply cache.', 'gm'); }
      E.computeVisible(g); emit(); cb && cb({ ok: true });
    } catch (e) { cb && cb({ ok: false, error: e.message }); }
  });
});
function SFring(c) { return E.SF.ring(c.q, c.r, 2).filter(t => !(t.q === c.q && t.r === c.r) && g.tiles[E.SF.key(t.q, t.r)].t !== 'hole' && !g.fleets.some(f => f.hp > 0 && f.q === t.q && f.r === t.r) && !g.colonies.some(x => x.q === t.q && x.r === t.r) && !g.strongholds.some(x => x.q === t.q && x.r === t.r)); }

const bye = async () => { saveNow(); try { await Promise.race([HA.restore(), new Promise(r => setTimeout(r, 2500))]); } catch (e) { } process.exit(0); };
process.on('SIGTERM', bye);
process.on('SIGINT', bye);
server.listen(PORT, '0.0.0.0', () => { console.log(`STARFALL ${require('./package.json').version} listening on ${PORT}`); console.log('STARFALL GM API: open (no application token).'); });
module.exports = { get game() { return g; } };
