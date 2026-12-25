'use strict';
// Client-side logic tests. The TV quality manager runs in a plain vm sandbox (no dependencies). The panel render tests use
// jsdom when it is installed (`npm i --no-save jsdom`) and are skipped otherwise, so a bare checkout still passes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
let JSDOM = null; try { ({ JSDOM } = require('jsdom')); } catch (_) {}
const E = require('../engine'), Personality = require('../personality');
const slice = (src, from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a + 1); assert.ok(a >= 0 && b > a, `anchor missing: ${from}`); return src.slice(a, b); };

function twoPlayerState(seed) {
  const g = E.createGame(seed, [{ name: 'Ann', class: 'Builder' }, { name: 'Bo', class: 'Vanguard' }]);
  g.players.forEach(p => g.colonies.push({ id: 'c' + p.id, name: 'Home ' + p.name, q: 5, r: 5, pop: 3, hp: 50, maxHp: 50, buildings: [], wonders: [], capital: true, ownerPid: p.id, queue: [], tier: 1 }));
  return g;
}

test('12.14 TV quality manager: glow throttle, adaptive step-down, cooldowned recovery, palette and text prefs', () => {
  const src = read('public/tv.js'); const core = slice(src, '  /* ───────── 12.14.0 display preferences', '  /* ───────── effects ───────── */');
  class FakeCtx { constructor() { this._sb = 0; } get shadowBlur() { return this._sb; } set shadowBlur(v) { this._sb = v; } }
  const store = {}; const classes = new Set();
  const sb = { console, setTimeout, clearTimeout, CanvasRenderingContext2D: FakeCtx, matchMedia: () => ({ matches: false }), localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } },
    document: { documentElement: { classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) } }, getElementById: () => ({ textContent: '' }), body: { classList: { add() {}, remove() {} } } },
    PCOL: ['#63eaff', '#ffd166', '#8ef0a0', '#ff8fb1', '#b28bff', '#ffa95c'], ART: require('../public/art'), ctx: new FakeCtx(), T: 0, W: 0, statDirty: false, S: null };
  sb.window = sb; vm.createContext(sb);
  vm.runInContext(core + '\nthis.api={Q,cycleGfx,cyclePal,cycleText,qualityTick,get level(){return qLevel},get pref(){return pref},setT(v){T=v}};', sb);
  const A = sb.api;
  sb.ctx.shadowBlur = 20; assert.equal(sb.ctx._sb, 20, 'HIGH passes glow through');
  A.cycleGfx(); assert.equal(A.level, 0); sb.ctx.shadowBlur = 20; assert.equal(sb.ctx._sb, 0, 'LOW removes glow');
  A.cycleGfx(); A.cycleGfx(); A.cycleGfx(); assert.equal(A.pref.gfx, 'auto'); assert.equal(A.level, 2);
  for (let i = 0; i < 60; i++) A.qualityTick(.04); assert.ok(A.level <= 1, 'drops on a slow screen');
  for (let i = 0; i < 400; i++) A.qualityTick(.04); assert.equal(A.level, 0, 'floors at LOW');
  for (let i = 0; i < 800; i++) A.qualityTick(1 / 70); assert.equal(A.level, 0, 'no upgrade inside the 60s cooldown');
  A.setT(500); for (let i = 0; i < 2400; i++) A.qualityTick(1 / 70); assert.ok(A.level >= 1, 'recovers slowly once stable');
  A.cyclePal(); assert.equal(sb.PCOL[0], '#E69F00'); assert.equal(sb.PCOL.length, 6); assert.equal(store.sfTvPal, 'cb'); A.cyclePal(); assert.equal(sb.PCOL[0], '#00B7E8', 'standard palette from art module');
  A.cycleText(); assert.ok(classes.has('tv-large'));
  A.cycleGfx(); const fixed = A.pref.gfx; for (let i = 0; i < 200; i++) A.qualityTick(.1); assert.equal(A.pref.gfx, fixed, 'a fixed setting is never overridden');
});

test('12.14 TV wires every new effect and cinematic moment, and the page carries the new controls', () => {
  const tv = read('public/tv.js'), html = read('public/index.html'), css = read('public/tv-ui.css');
  for (const k of ["k === 'era'", "k === 'eraEvent'", "k === 'cache'", "k === 'crewGoal'", "k === 'raceEnd'", "k === 'directive'", "k === 'training'"]) assert.ok(tv.includes(k), k);
  for (const id of ['loopCard', 'loopBody', 'dispBtn', 'dispPanel', 'dispGfx', 'dispPal', 'dispTxt']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(css, /body\.cine::before/); assert.match(css, /html\.tv-large/); assert.match(css, /prefers-reduced-motion/);
  assert.ok(tv.includes('PCOL_CB') && read('public/art.js').includes('E69F00'), 'Okabe-Ito palette present (art module)');
});

test('12.14 server fx types that the TV handles are really emitted by the engine modules', () => {
  const emitted = ['directives.js', 'crew.js', 'pacing.js', 'training.js'].map(read).join('\n');
  for (const k of ["'era'", "'eraEvent'", "'cache'", "'crewGoal'", "'raceEnd'", "'directive'", "'training'"]) assert.ok(emitted.includes(`fx(g, ${k}`), `no module emits ${k}`);
});

test('12.14 TV command loop card renders era, crew goal, race, captains and victory routes', { skip: !JSDOM && 'jsdom not installed' }, () => {
  const src = read('public/tv.js'); const fn = slice(src, '  function renderLoopCard() {', '  const esc = s =>');
  const g = twoPlayerState(31337); const S = E.publicState(g); S.players[0].directives.streak = 3; S.players[1].pacing.catchup = 0.25;
  const w = new JSDOM('<body><div id="loopBody"></div></body>', { runScripts: 'outside-only' }).window; w.S = S;
  w.eval(`const PCOL=['#63eaff','#ffd166','#8ef0a0','#ff8fb1','#b28bff','#ffa95c'];const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));${fn}\nwindow.renderLoopCard=renderLoopCard;`);
  w.renderLoopCard(); const h = w.document.getElementById('loopBody').innerHTML;
  assert.match(h, /ERA 1 \u00b7 FRONTIER/); assert.match(h, /CREW GOAL/); assert.match(h, /RIVALRY RACE/); assert.equal((h.match(/lp-cap"/g) || []).length, 2); assert.match(h, /AID/);
});

test('12.14 phone panels render training, directives, crew, race, offers and victory routes and send the right actions', { skip: !JSDOM && 'jsdom not installed' }, async () => {
  const src = read('public/play.js');
  const block = slice(src, '  /* ---------- 12.10.0 Command Directives', '  function renderBridgeBrief(){');
  const pal = slice(src, '  const PCOL = [', 'applyPalette();') + 'applyPalette();';
  const g = twoPlayerState(4242), p0 = g.players[0]; g.factions.syndicate.met = g.factions.helix.met = g.factions.choir.met = true; p0.civ.resources.credits = 3000; p0.civ.resources.crystals = 500; g.turn = 5;
  Personality.tick(g, { log: E.log, fx: E.fx }); g.factions.choir.grudge = { [p0.id]: 4 }; p0.catchup = 0.25;
  const me = E.publicState(g).players.find(x => x.id === p0.id);
  const w = new JSDOM('<body><section id="trainingPanel"></section><section id="directivesPanel"></section><section id="loopPanel"></section></body>', { runScripts: 'outside-only' }).window; w.me = me; w.toasts = []; w.sent = [];
  w.eval(`const $=id=>document.getElementById(id);const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const toast=t=>toasts.push(t);const sfx=()=>{};
    const localStorage={_d:{},getItem(k){return this._d[k]||null},setItem(k,v){this._d[k]=v}};${pal}\nconst send=async(t,x)=>{sent.push([t,x]);return {ok:true};};\n${block}\nwindow.go=()=>{renderDirectives();renderTraining();renderLoopExtras();};window.PCOL=PCOL;`);
  w.go(); const d = w.document, n = s => d.querySelectorAll(s).length;
  assert.equal(n('#trainingPanel .tr-next'), 1); assert.equal(n('.tr-steps li'), 5); assert.equal(n('.dir-reroll'), 3); assert.equal(n('.aid-badge'), 1);
  assert.ok(n('.lx-card.offer') >= 2); assert.ok(n('.lx-fac') >= 3); assert.match(d.body.textContent, /SINGLED YOU OUT/); assert.match(d.body.textContent, /VICTORY ROUTES/); assert.match(d.body.textContent, /RIVALRY RACE/);
  d.querySelector('.dir-reroll').click(); d.querySelector('[data-accept="1"]').click(); d.querySelector('[data-accept="0"]').click();
  const pt = d.getElementById('palToggle'); pt.checked = true; pt.dispatchEvent(new w.Event('change')); await new Promise(r => setTimeout(r, 30));
  assert.deepEqual(w.sent.map(s => s[0]), ['directiveReroll', 'respondOffer', 'respondOffer']); assert.equal(w.sent[1][1].accept, true); assert.equal(w.sent[2][1].accept, false); assert.equal(w.PCOL[0], '#E69F00');
});
