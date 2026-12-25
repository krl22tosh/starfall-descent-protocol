'use strict';
/* 12.28.1 — Karl: TV galaxy invisible (HUD alive, map gone) after 12.28.0,
   and engaging an enemy showed nothing in the phone personal view.
   Root cause (TV): buildBackground() only ran when spacefx was not ready,
   but spacefx sets ready=true synchronously, so bg/star/vignette layers were
   null forever. Pre-12.28 that threw at the vignette draw, after the map.
   12.28.0 LOW quality disables spacefx, moving the null drawImage BEFORE
   the map. TV app starts MEDIUM and adaptive quality drops to LOW. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('12.28.1 TV frame at LOW quality draws the map instead of throwing on null layers', () => {
  const E = require('../engine');
  const g = E.createGame(42, []);
  E.addPlayer(g, 'Karl', 'Vanguard');
  if (E.computeVisible) E.computeVisible(g);
  const state = E.publicState(g, { serverTime: Date.now() });
  assert.ok(Object.keys(state.tiles).length > 0, 'live game state has tiles');

  const calls = {};
  const mkCtx = canvas => new Proxy({ canvas, globalAlpha: 1 }, {
    get(t, p) {
      if (p in t) return t[p];
      return (...a) => {
        calls[p] = (calls[p] || 0) + 1;
        if (p === 'drawImage' && !a[0]) throw new TypeError('drawImage null layer');
        if (/^create.*Gradient$/.test(p)) return { addColorStop() {} };
        if (p === 'measureText') return { width: 20 };
        return undefined;
      };
    },
    set(t, p, v) { t[p] = v; return true; },
  });
  const mkEl = id => {
    const el = {
      id: id || '', children: [], style: {}, dataset: {}, width: 300, height: 150, textContent: '', innerHTML: '',
      classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, toggle(c, f) { if (f) this._s.add(c); else this._s.delete(c); }, contains(c) { return this._s.has(c); } },
      appendChild(c) { el.children.push(c); return c; }, addEventListener() {}, removeEventListener() {},
      setAttribute() {}, getAttribute() { return null; }, removeAttribute() {}, remove() {},
      querySelector() { return mkEl('q'); }, querySelectorAll() { return []; },
      getBoundingClientRect() { return { width: 1280, height: 720, left: 0, top: 0 }; },
      getContext() { if (!el._ctx) el._ctx = mkCtx(el); return el._ctx; },
      matches() { return false; }, focus() {}, click() {}, pause() {}, play() { return Promise.resolve(); }, load() {}, animate() { return {}; },
    };
    el.parentElement = el;
    return el;
  };
  const els = {};
  const saved = {};
  const setG = (k, v) => { saved[k] = global[k]; global[k] = v; };
  let rafCb = null;
  const handlers = {};
  try {
    setG('window', global); setG('self', global);
    setG('innerWidth', 1280); setG('innerHeight', 720); setG('devicePixelRatio', 1.33);
    setG('localStorage', { _: { sfTvGfx: 'low' }, getItem(k) { return this._[k] ?? null; }, setItem(k, v) { this._[k] = v; } });
    setG('StarfallNative', { gameStateReady() {} });
    setG('document', {
      documentElement: mkEl('html'), body: mkEl('body'), visibilityState: 'visible',
      getElementById(id) { return els[id] || (els[id] = mkEl(id)); },
      createElement(tag) { return mkEl(tag); },
      querySelector() { return mkEl('q'); }, querySelectorAll() { return []; }, addEventListener() {},
    });
    setG('CanvasRenderingContext2D', function () {});
    setG('getComputedStyle', () => ({ display: 'none' }));
    setG('matchMedia', () => ({ matches: false, addEventListener() {} }));
    setG('fetch', () => Promise.reject(new Error('offline')));
    setG('addEventListener', () => {});
    setG('requestAnimationFrame', cb => { rafCb = cb; return 1; });
    setG('setInterval', () => 0);
    setG('io', () => ({ on(ev, fn) { handlers[ev] = fn; }, emit() {} }));
    setG('SF', require('../public/shared'));
    // spacefx exactly as shipped: ready synchronously, LOW quality disables it
    setG('STARFALL_SPACEFX', { ready: true, enabled: true, draw() {}, setEnabled(v) { this.enabled = !!v; } });

    eval(read('public/art.js'));
    eval(read('public/device-profile.js'));
    eval(read('public/starfall3d.js'));
    assert.equal(global.STARFALL_3D.enabled, false, 'lean TV app defaults DETAIL flat');
    assert.equal(global.STARFALL_3D.effective, false, 'overlay gated off on lean');
    eval(read('public/tv.js'));
    handlers.state(state);
    let now = performance.now();
    for (let i = 0; i < 30; i++) { const cb = rafCb; rafCb = null; now += 16.7; cb(now); }
    assert.ok(calls.drawImage > 50, `map layers drawn at LOW (drawImage x${calls.drawImage})`);
    assert.ok(calls.fill > 1000, `terrain hexes painted (fill x${calls.fill})`);
    assert.equal(els.stage.style.opacity, '1', 'stage opacity restored in 2D');
  } finally {
    for (const k of Object.keys(saved)) { if (saved[k] === undefined) delete global[k]; else global[k] = saved[k]; }
    delete global.STARFALL_3D; delete global.STARFALL_SPACEFX; delete global.SFArt; delete global.SFDeviceProfile;
  }
});

test('12.28.1 TV background layers always built, null-guarded, frame watchdog', () => {
  const tv = read('public/tv.js');
  assert.match(tv, /if \(!bgLayer \|\| !starLayer \|\| !vignette/, 'layout always ensures background layers');
  assert.doesNotMatch(tv, /if \(!window\.STARFALL_SPACEFX \|\| !window\.STARFALL_SPACEFX\.ready\) buildBackground\(\)/,
    'old ready-gate that left layers null is gone');
  assert.match(tv, /else if \(bgLayer && starLayer\)/, 'backdrop draw null-guarded');
  assert.match(tv, /if \(vignette\) ctx\.drawImage\(vignette/, 'vignette draw null-guarded');
  assert.match(tv, /map-blank watchdog/, 'frame watchdog present');
  assert.match(tv, /try \{ frameInner\(now\); \} catch/, 'frame errors cannot blank the galaxy');
});

test('12.28.1 phone personal view renders engage/combat fx', () => {
  const play = read('public/play.js');
  assert.match(play, /function drawCombatFx\(g, s\)/, 'combat fx renderer');
  assert.match(play, /drawCombatFx\(g, s\);/, 'drawn on the phone map');
  assert.match(play, /else if \(f\.type === 'attack'\) \{\s*\n\s*pushCombatFx\(f\)/, 'attack fx consumed');
  assert.match(play, /else if \(f\.type === 'destroy'\) \{ pushCombatFx\(f\)/, 'destroy fx consumed');
  assert.match(play, /CRIT /, 'crit damage float');
  assert.match(play, /'MISS'/, 'miss float');
  assert.match(play, /HP`/, 'remaining HP in damage float');
  assert.match(play, /DESTROYED/, 'kill explosion label');
  assert.match(play, /mapFxEnabled \?/, 'reduced-motion / FX-off respected');
  // server really emits the fields the phone now renders
  const engine = read('engine.js');
  assert.match(engine, /fx\(g, 'attack', \{ from:.*to:.*dmg:.*hit:/, 'engine attack fx carries from/to/dmg/hit');
});

test('12.28.2 versions track across server and apps', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.34.0');
  for (const mod of ['android', 'androidtv']) {
    const gradle = read(`${mod}/app/build.gradle`);
    assert.match(gradle, /versionName '12\.34\.0'/, mod);
    assert.match(gradle, /versionCode 12340/, mod);
  }
});
