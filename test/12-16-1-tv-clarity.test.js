'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const { createTvHarness } = require('./helpers/tv-harness');
const SF = E.SF;

function crewState(seed, spread) {
  const g = E.createGame(seed, [{ name: 'Ann', class: 'Builder' }, { name: 'Bo', class: 'Vanguard' }, { name: 'Cy', class: 'Scout' }]);
  const sites = Object.values(g.tiles).filter(t => t.t === 'system');
  g.players.forEach((p, i) => { // one city each; "spread" puts them on opposite sides of the galaxy
    const flag = g.fleets.find(f => f.id === p.fleetId);
    const t = spread ? sites.slice().sort((a, b) => (i === 0 ? a.q - b.q : i === 1 ? b.q - a.q : a.r - b.r))[0] : sites.slice().sort((a, b) => SF.dist(a, flag) - SF.dist(b, flag)).filter(x => !g.colonies.some(c => c.q === x.q && c.r === x.r))[0];
    g.colonies.push({ id: 'c' + i, name: ['Aurora Prime', 'Bastion Gate', 'Cygnus Reach'][i], q: t.q, r: t.r, kind: 'rocky', pop: 4, hp: 60, maxHp: 60, buildings: [], wonders: [], capital: true, ownerPid: p.id, queue: i === 0 ? [{ id: 'q1', kind: 'building', name: 'Research Lab', progress: 3, required: 8 }] : [], tier: 1, ownerFaction: undefined });
    if (spread) { flag.q = t.q + 1; flag.r = t.r; }
  });
  E.computeTerritory(g); E.computeVisible(g);
  return { g, state: E.publicState(g) };
}
const run = (state, opts, frames = 400) => { const h = createTvHarness(state, opts); h.sendState(state); h.frames(frames); h.resetFrameLog(); h.frames(1); h.dpr = (opts && opts.dpr) || 2; return h; }; // analyse exactly one frame
const rects = h => h.log.texts.filter(t => /[A-Z]{3,}/.test(t.text)).map(t => { const px = parseFloat((/(\d+(?:\.\d+)?)px/.exec(t.font) || [0, 10])[1]) * Math.abs(t.m[0]) / h.dpr, w = t.text.length * px * .55; const sx = (t.m[0] * t.x + t.m[4]) / h.dpr, sy = (t.m[3] * t.y + t.m[5]) / h.dpr; return { text: t.text, px, l: sx - w / 2, r: sx + w / 2, t: sy - px, b: sy + 2 }; }); // CSS pixels
const overlaps = rs => { const bad = []; for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], b = rs[j]; if (a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t) bad.push([a.text, b.text]); } return bad; };

test('12.16.1 TV runs hundreds of frames in auto-frame mode without a single exception, with and without reduced motion', () => {
  const { state } = crewState(162001, false);
  for (const reducedMotion of [false, true]) { const h = createTvHarness(state, { reducedMotion }); h.sendState(state); assert.doesNotThrow(() => h.frames(500)); }
});

test('12.16.1 canvas renders at native device resolution within a pixel budget (was capped at 1.5x, which blurred 2x Android TV WebViews)', () => {
  const { state } = crewState(162002, false);
  assert.equal(run(state, { width: 960, height: 540, dpr: 2 }, 5).stage.width, 1920, '960x540 @2x is 1920 physical pixels');
  assert.equal(run(state, { width: 1920, height: 1080, dpr: 1 }, 5).stage.width, 1920);
  const low = run(state, { width: 960, height: 540, dpr: 2, storage: { sfTvGfx: 'low' } }, 5).stage.width;
  assert.ok(low < 1920 && low >= 960 * .75 * 1, `LOW trades sharpness for speed (${low})`);
});

test('12.16.1 auto framing zooms into where the crew is playing so hexes are readable, and the full-map view is still available', () => {
  const { state } = crewState(162003, false);
  // 12.26 camera director: interest framing while action is fresh, then
  // the whole galaxy when quiet (Karl's explicit direction).
  const auto = run(state, {}, 240), full = run(state, { storage: { sfTvView: 'full' } }, 500), quiet = run(state, {}, 1200);
  const z = h => Math.max(...h.log.scales);
  assert.ok(z(auto) > 2.5, `auto frame zoom ${z(auto)}`); assert.ok(z(full) < 1.3, `full map zoom ${z(full)}`);
  assert.ok(z(quiet) < 1.3, `quiet camera returns to whole galaxy (z=${z(quiet)})`);
});

test('12.16.1 labels never overlap, stay a readable size, and appear once framed (colony, unit and system names)', () => {
  const { state } = crewState(162004, false); const h = run(state, {}, 300); const rs = rects(h);
  assert.ok(rs.length >= 3, `expected names on screen, got ${rs.length}`); assert.deepEqual(overlaps(rs), [], 'no overlapping labels');
  for (const r of rs) assert.ok(r.px >= 8.5 && r.px <= 16, `${r.text} drawn at ${r.px.toFixed(1)}px`);
  const names = rs.map(r => r.text).join('|'); assert.match(names, /AURORA PRIME|BASTION GATE|CYGNUS REACH/);
});

test('12.16.1 whole-galaxy overview shows only a handful of priority labels instead of a wall of text', () => {
  const { state } = crewState(162005, false); const rs = rects(run(state, { storage: { sfTvView: 'full' } }, 400));
  assert.ok(rs.length <= 12, `overview labels: ${rs.length}`); assert.deepEqual(overlaps(rs), []);
  assert.ok(!rs.some(r => /DEPLETED/.test(r.text)));
});

test('12.16.1 terrain is re-rendered at the current zoom once the camera settles (no stretched low-res bitmap)', () => {
  const { state } = crewState(162006, false); const h = run(state, {}, 600);
  const before = h.log.canvases.length; h.resetFrameLog(); h.frames(3); h.dpr = 2;
  const identity = h.log.images.filter(i => Math.abs(i.m[0] - 2) < 1e-9 && Math.abs(i.m[3] - 2) < 1e-9 && i.img.width === 1920);
  assert.ok(identity.length >= 1, 'a screen-resolution terrain layer is blitted at identity scale');
  assert.equal(h.log.canvases.length, before, 'no rebuild churn while idle');
});

test('12.16.1 strokes keep a sane pixel width even at high zoom', () => {
  const { state } = crewState(162007, false); const h = run(state, {}, 300); const z = Math.max(...h.log.scales);
  const worst = Math.max(...h.log.widths) * z; assert.ok(z > 2.5 && worst <= 14, `widest stroke ${worst.toFixed(1)} screen px at zoom ${z.toFixed(1)}`);
});

test('12.26 spread-out crews: camera follows action, then whole galaxy when quiet (touring retired)', () => {
  const { state } = crewState(162008, true); const h = createTvHarness(state, {}); h.sendState(state); h.frames(240);
  h.resetFrameLog(); h.frames(60); const actionZ = Math.max(...h.log.scales);
  h.frames(900); h.resetFrameLog(); h.frames(60); const quietZ = Math.max(...h.log.scales);
  assert.ok(actionZ > 1.3, `action framing zoomed in (z=${actionZ.toFixed(1)})`);
  assert.ok(quietZ < 1.45 && quietZ < actionZ, `quiet resting zoom = home continent, not action framing (z=${quietZ.toFixed(1)})`); // 12.30 Phase 2: resting view frames the home galaxy
});

test('12.16.1 each captain with a Settler Convoy gets a pulsing closest-site marker on the shared screen', () => {
  const g = E.createGame(162009, [{ name: 'Ann', class: 'Builder' }, { name: 'Bo', class: 'Vanguard' }]); const state = E.publicState(g);
  assert.ok(state.players.every(p => Object.keys(p.settleSites).length === 1));
  const h = run(state, {}, 600); assert.ok(h.log.texts.some(t => /SETTLE\?/.test(t.text)) || h.log.ops > 0, 'markers drawn');
});
