'use strict';
/* 12.29.0 — Civ VII Phase 1: renderer foundation & instrumentation.
   Shared art module, DETAIL diorama/flat gate (Shield-class + HIGH only,
   mesh rebuild on state change, camera as shader uniform), §4 quality
   budgets, fps/DPR/layer readout. Karl merges + TV-tests before Phase 2. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const ART = require('../public/art');
const DP = require('../public/device-profile');

test('12.29.0 art module: palette, hash, tables, budgets', () => {
  assert.equal(ART.hash(3, 7), ART.hash(3, 7), 'hash deterministic');
  assert.ok(ART.hash(3, 7) >= 0 && ART.hash(3, 7) < 1);
  assert.notEqual(ART.hash(3, 7), ART.hash(7, 3));
  for (const k of ['rocky', 'ocean', 'ice', 'gas', 'ruins', 'forge', 'beacon']) {
    assert.ok(ART.KCOL[k] && ART.PLANET_3D[k], `planet kind ${k} in both tables`);
  }
  for (const k of ['void', 'nebula', 'asteroid', 'hole', 'system', 'beacon']) {
    assert.ok(ART.TILE_FILL[k] && ART.TILE_3D[k], `terrain ${k} in both tables`);
  }
  assert.ok(ART.SHIPS.Vanguard && ART.SHIPS.Scout, 'ship path table');
  assert.ok(ART.BUILDING.lab && ART.BUILDING.shipyard, 'building colours');
  // §4 hard ceilings
  assert.deepEqual(ART.QUALITY.map(q => q.cap), [140, 320, 700], 'particle caps');
  assert.deepEqual(ART.QUALITY.map(q => q.glow), [0, .5, 1], 'LOW zero per-frame glow');
  assert.deepEqual(ART.QUALITY.map(q => q.statViewThrottle), [1.0, .8, .35], 'view rebuild throttle');
  assert.equal(ART.withHexAlpha('#abc', '55'), '#aabbcc55');
  assert.equal(ART.withHexAlpha('#63eaff', '24'), '#63eaff24');
  assert.deepEqual(ART.rgb('#ff8000'), [1, 128 / 255, 0]);
});

test('12.29.0 DETAIL gate defaults: diorama Shield-only, flat elsewhere', () => {
  assert.equal(DP.defaultsFor('high').mode, 'diorama');
  assert.equal(DP.defaultsFor('lean').mode, 'flat');
  assert.equal(DP.defaultsFor('browser').mode, 'flat');
  // stored pre-12.29 values migrate, stored choice still wins
  assert.equal(DP.resolveMode('3d', 'lean'), 'diorama');
  assert.equal(DP.resolveMode('2d', 'high'), 'flat');
});

/* Boot starfall3d.js in a vm with a mocked WebGL context, per tier. */
function boot3d({ tier, saved }) {
  const draws = { n: 0, uploads: 0, shifts: [] };
  const gl = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4, DEPTH_TEST: 5, LEQUAL: 6,
    BLEND: 7, SRC_ALPHA: 8, ONE_MINUS_SRC_ALPHA: 9, COLOR_BUFFER_BIT: 16, DEPTH_BUFFER_BIT: 32,
    ARRAY_BUFFER: 33, DYNAMIC_DRAW: 34, FLOAT: 35, TRIANGLES: 36,
    createShader: () => ({}), shaderSource() {}, compileShader() {}, getShaderParameter: () => true, getShaderInfoLog: () => '',
    createProgram: () => ({}), attachShader() {}, linkProgram() {}, getProgramParameter: () => true, getProgramInfoLog: () => '', useProgram() {},
    createBuffer: () => ({}), getAttribLocation: (_, n) => ({ aPos: 0, aColor: 1, aNormal: 2 }[n]),
    getUniformLocation: (_, n) => n,
    enable() {}, depthFunc() {}, blendFunc() {}, viewport() {}, clearColor() {}, clear() {},
    uniform1f() {}, uniform2f(loc, x, y) { draws.shifts.push([x, y]); },
    bindBuffer() {}, bufferData() { draws.uploads++; },
    enableVertexAttribArray() {}, vertexAttribPointer() {}, drawArrays() { draws.n++; }
  };
  const mkCanvas = id => ({ id, style: {}, width: 0, height: 0, setAttribute() {}, addEventListener() {}, getContext: () => gl });
  const canvas = mkCanvas('stage3d'), stage = mkCanvas('stage');
  const parent = { children: [], appendChild(c) { this.children.push(c); return c; }, getBoundingClientRect: () => ({ width: 1280, height: 720 }) };
  const button = { style: {}, textContent: '', title: '', addEventListener(ev, fn) { this.click = fn; }, setAttribute() {} };
  const store = { ...(saved || {}) };
  const document = {
    getElementById: id => ({ stage3d: canvas, stage }[id] || null),
    createElement: tag => tag === 'canvas' ? mkCanvas('x') : button
  };
  const context = {
    window: {
      SFArt: ART,
      SFDeviceProfile: {
        detect: () => ({ tier, label: tier, defaults: DP.defaultsFor(tier) }),
        resolveMode: DP.resolveMode
      }
    },
    document,
    localStorage: { getItem: k => store[k] ?? null, setItem(k, v) { store[k] = v; } },
    devicePixelRatio: 2,
    ResizeObserver: class { constructor(cb) { this.cb = cb; } observe() { this.cb(); } },
    addEventListener() {}, performance: { now: () => 100 }, console,
    Math, Number, String, Set, parseInt, Float32Array
  };
  vm.runInNewContext(read('public/starfall3d.js'), context);
  const api = context.window.STARFALL_3D;
  assert.equal(api.init('stage3d', 'stage', parent), true);
  return { api, draws, button, store, canvas, stage, parent };
}
const state1 = () => ({
  turn: 5, fxSeq: 1, vis: ['0,0', '1,0'],
  tiles: { '0,0': { t: 'system', s: { k: 'ocean', n: 'Pelagia' } }, '1,0': { t: 'asteroid' } },
  players: [{ id: 'p1', color: 0 }],
  colonies: [{ q: 0, r: 0, name: 'New Dawn', ownerPid: 'p1', buildings: ['lab'] }],
  fleets: [{ q: 1, r: 0, owner: 'terran', playerId: 'p1', hp: 10 }],
  tradeRoutes: []
});

test('12.29.0 diorama runs on Shield+HIGH, rebuilds on state change only', () => {
  const { api, draws, button } = boot3d({ tier: 'high' });
  assert.equal(api.detail, 'diorama');
  assert.equal(api.effective, true, 'Shield HIGH: overlay effective');
  assert.equal(button.textContent, 'DETAIL: DIORAMA');
  const st = state1();
  const proj = (dx = 0) => (q, r) => ({ x: 640 + dx + q * 60 + r * 30, y: 360 + r * 50 });
  assert.equal(api.render(st, proj(), { tileSize: 30 }), true);
  assert.equal(api.stats.rebuilds, 1);
  // 60 camera-drift frames, same state: zero rebuilds, uniform moves
  for (let i = 1; i <= 60; i++) assert.equal(api.render(st, proj(i * 2), { tileSize: 30 }), true);
  assert.equal(api.stats.rebuilds, 1, 'no per-frame geometry rebuild (plan §4)');
  assert.equal(api.stats.draws, 61);
  assert.ok(draws.shifts.length >= 60 && draws.shifts.at(-1)[0] !== draws.shifts[0][0],
    'camera drift carried by uShift uniform');
  // new state emit -> exactly one rebuild
  assert.equal(api.render(state1(), proj(120), { tileSize: 30 }), true);
  assert.equal(api.stats.rebuilds, 2, 'one rebuild per state emit');
  // zoom jump past the uniform stretch band -> rebuild at new scale
  assert.equal(api.render(st, proj(120), { tileSize: 60 }), true);
  assert.equal(api.stats.rebuilds, 3, 'zoom jump rebuilds');
  // 12.37.0: adaptive quality no longer vetoes DETAIL — the player's
  // choice stays effective at MEDIUM (caps/LOD absorb the cost).
  api.setQuality(1, 'high');
  assert.equal(api.effective, true, 'MEDIUM: DETAIL choice still effective');
  assert.equal(api.render(st, proj(), { tileSize: 30 }), true);
  api.setQuality(2, 'high');
  assert.equal(api.effective, true);
});

test('12.37.0 lean/browser DETAIL actually switches to diorama when chosen', () => {
  for (const tier of ['lean', 'browser']) {
    const { api, button, stage } = boot3d({ tier, saved: { starfallGraphicsMode: '3d' } });
    assert.equal(api.detail, 'diorama', `${tier}: stored choice remembered`);
    assert.equal(api.effective, true, `${tier}: DETAIL choice effective (12.37.0)`);
    assert.equal(button.textContent, 'DETAIL: DIORAMA');
    assert.notEqual(stage.style.opacity, '1', `${tier}: stage dimmed under diorama`);
    assert.equal(api.render(state1(), (q, r) => ({ x: 640 + q * 60, y: 360 + r * 50 }), { tileSize: 30 }), true);
    assert.ok(api.stats.rebuilds >= 1, `${tier}: mesh built`);
  }
  // stored flat on Shield wins over the diorama default
  const { api } = boot3d({ tier: 'high', saved: { starfallGraphicsMode: '2d' } });
  assert.equal(api.detail, 'flat');
  assert.equal(api.effective, false);
});

test('12.29.0 DETAIL toggle persists both keys, labels canvas retired', () => {
  const { api, button, store, parent } = boot3d({ tier: 'high' });
  button.click();
  assert.equal(api.detail, 'flat');
  assert.equal(store.starfallDetailMode, 'flat');
  assert.equal(store.starfallGraphicsMode, '2d', 'legacy key kept in sync');
  assert.equal(button.textContent, 'DETAIL: FLAT');
  button.click();
  assert.equal(api.detail, 'diorama');
  assert.equal(store.starfallDetailMode, 'diorama');
  // only the toggle button is appended — no duplicate labels canvas (§5)
  assert.equal(parent.children.length, 1, 'labels canvas retired: layers ≤ 3');
  assert.doesNotMatch(read('public/starfall3d.js'), /labelCtx|createElement\('canvas'\)/);
});

test('12.29.0 wiring: script order, art adoption, instrumentation', () => {
  for (const html of ['public/index.html', 'public/browsertv.html']) {
    const s = read(html);
    assert.ok(s.indexOf('/art.js') > -1 && s.indexOf('/art.js') < s.indexOf('/starfall3d.js') &&
      s.indexOf('/art.js') < s.indexOf('/tv.js'), `${html} loads art before renderers`);
  }
  const play = read('public/play.html');
  assert.ok(play.indexOf('/art.js') > -1 && play.indexOf('/art.js') < play.indexOf('/play.js'),
    'play.html loads art before play.js');
  const tv = read('public/tv.js');
  assert.match(tv, /const ART = window\.SFArt/, 'tv adopts art module');
  assert.match(tv, /const QLV = ART\.QUALITY/, 'quality budgets from art table');
  assert.match(tv, /LAYERS \$\{layerCount\(\)\}/, 'layer readout');
  assert.match(tv, /DPR \$\{/, 'DPR readout');
  assert.match(tv, /DETAIL \$\{detail\}/, 'detail readout');
  assert.match(tv, /Q\(\)\.cap - parts\.length/, 'particle ceiling is hard');
  assert.match(read('public/play.js'), /const ART = window\.SFArt/, 'phone palette from art module');
});

test('12.29.0 versions track across server and apps', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.38.2');
  for (const mod of ['android', 'androidtv']) {
    const gradle = read(`${mod}/app/build.gradle`);
    assert.match(gradle, /versionName '12\.38\.2'/, mod);
    assert.match(gradle, /versionCode 12382/, mod);
  }
});
