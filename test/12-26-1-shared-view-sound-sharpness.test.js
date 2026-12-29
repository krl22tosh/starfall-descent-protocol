'use strict';
/* 12.26.1 — Karl: "the music and voice game narration no longer play, the
 * shared view feels and looks blurry." Runs the real public/tv.js in the
 * harness: sound pill + unlock retry, crisp terrain at home zoom, DPR
 * budgets, and the fog/vis comment bug. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine');
const { createTvHarness } = require('./helpers/tv-harness');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

function baseState(seed = 122611) {
  const g = E.createGame(seed, [{ name: 'Ann', class: 'Vanguard' }]);
  return E.publicState(g);
}
const tick = () => new Promise(r => setImmediate(r));

test('12.26.1 sound pill shows on load, map renders behind it, no blocking gate returns', () => {
  const h = createTvHarness(baseState(), {});
  const pill = h.bodyChild('soundPill');
  assert.ok(pill, 'pill is created by tv.js so /, /tv and /browsertv all get it');
  assert.match(pill.textContent, /Press OK \/ tap for sound/);
  assert.match(pill.style.cssText, /position:fixed/);
  assert.doesNotMatch(pill.style.cssText, /inset:0/, 'pill is a corner hint, not a full-screen gate');
  // The shared view is fully playable while the pill is up.
  h.sendState(baseState());
  assert.doesNotThrow(() => h.frames(30));
  assert.ok(h.log.images.length > 0, 'map layers drawn behind the pill');
  assert.ok(h.bodyChild('soundPill'), 'pill persists until a gesture unlocks sound');
  for (const page of ['public/index.html', 'public/browsertv.html']) {
    const html = read(page);
    assert.match(html, /src="\/tv\.js"/, `${page} loads tv.js (and therefore the pill)`);
    assert.doesNotMatch(html, /id="(enableSound|soundGate)"/, `${page} has no blocking gate`);
  }
  assert.match(read('public/broadcast.css'), /sf-broadcast-mode #soundPill/, 'broadcast capture hides the pill');
});

test('12.26.1 unlock retries while the AudioContext is suspended, then queued narration speaks', async () => {
  const played = [], spoken = [];
  let unlockCalls = 0;
  const sfx = {
    ctx: { state: 'suspended', resume: () => Promise.resolve() },
    ready: true,
    unlock() { unlockCalls++; return true; },
    play(n) { played.push(n); },
    setVolume() {}, setFlags() {}, duck() {}, setMood() {}
  };
  const speechSynthesis = {
    getVoices: () => [], resume() {},
    speak(u) { spoken.push(u); }
  };
  const state = baseState(122612);
  state.narrSeq = 5;
  state.narr = [{ id: 5, text: 'The colony endures.', kind: 'story' }];
  const h = createTvHarness(state, { sfx, speechSynthesis });
  h.sendState(state);
  h.frames(10);
  assert.equal(spoken.length, 0, 'narration waits for the unlock gesture');

  // First remote press: browser keeps the context suspended. Previously
  // `unlocked` flipped anyway and no later gesture ever retried.
  h.fireWindow('keydown');
  await tick();
  assert.equal(unlockCalls, 1);
  assert.ok(h.bodyChild('soundPill'), 'pill stays up while the context is suspended');
  assert.equal(spoken.length, 0, 'narration still queued, not dropped');

  // Second press with a running context completes the unlock.
  sfx.ctx.state = 'running';
  h.fireWindow('keydown');
  await tick();
  assert.equal(unlockCalls, 2, 'gesture retried the unlock');
  assert.equal(h.bodyChild('soundPill'), null, 'pill disappears once sound is live');
  assert.ok(played.includes('ok'), 'confirmation chime plays (music engine running)');
  assert.deepEqual(spoken.map(u => u.text), ['The colony endures.'], 'queued narration speaks instead of being lost');
  if (spoken[0] && spoken[0].onend) spoken[0].onend();
});

test('12.26.1 with no audio engine a gesture still dismisses the pill (picture never blocked)', () => {
  const h = createTvHarness(baseState(122613), {});
  assert.ok(h.bodyChild('soundPill'));
  h.fireWindow('pointerdown');
  assert.equal(h.bodyChild('soundPill'), null);
});

test('12.26.1 terrain is crisp at home zoom (old settled && z>1.25 gate never sharpened it)', () => {
  const state = baseState(122614);
  const h = createTvHarness(state, { storage: { sfTvView: 'full' } });
  h.sendState(state);
  h.frames(180);
  h.resetFrameLog();
  h.frames(3);
  const homeZ = Math.max(...h.log.scales);
  assert.ok(homeZ < 1.3, `home/whole-galaxy zoom (z=${homeZ.toFixed(2)})`);
  const crisp = h.log.images.filter(i => i.img.width === h.stage.width && Math.abs(i.m[0] - 2) < 0.05 && Math.abs(i.m[3] - 2) < 0.05);
  assert.ok(crisp.length >= 1, 'screen-resolution terrain layer blitted ~identity at home zoom, not a stretched bitmap');
  assert.doesNotMatch(read('public/tv.js'), /settled && cam\.z > 1\.25/, 'zoom gate is gone');
});

test('12.26.1 DPR budgets: HIGH is native DPR 2 at 1080p CSS, floor 1.0 at every level', () => {
  const state = baseState(122615);
  const run = opts => { const h = createTvHarness(state, opts); h.sendState(state); h.frames(5); return h.stage.width; };
  assert.equal(run({ width: 1920, height: 1080, dpr: 2 }), 3840, 'HIGH renders a 4K TV at native 3840, not ~2731 upscaled');
  const medium = run({ width: 1920, height: 1080, dpr: 2, storage: { sfTvGfx: 'medium' } });
  assert.ok(medium > 1920 && medium < 3840, `MEDIUM between native and 1x (${medium})`);
  assert.equal(run({ width: 1920, height: 1080, dpr: 2, storage: { sfTvGfx: 'low' } }), 1920, 'LOW floors at 1.0, never 0.85');
  assert.match(read('public/spacefx.js'), /Math\.min\(devicePixelRatio\|\|1,dprCap\)/, 'backdrop cap is profile-driven (12.28.2), never 0.9x');
});

test('12.26.1 explored tiles are not fogged (vis assignment no longer swallowed by a comment)', () => {
  const state = baseState(122616);
  state.vis = E.SF.allTiles().map(t => E.SF.key(t.q, t.r)); /* every hex visible: zero fog */
  const h = createTvHarness(state, {});
  h.sendState(state);
  h.frames(30);
  const fog = h.log.fills.filter(f => f === '#000308'); /* 12.37.0 black-space fog */
  assert.equal(fog.length, 0, 'no fog overlay when every tile is visible');

  const dark = baseState(122616);
  dark.vis = [];
  const h2 = createTvHarness(dark, {});
  h2.sendState(dark);
  h2.frames(30);
  assert.ok(h2.log.fills.some(f => f === '#000308'), 'unseen tiles still get black-star fog (sanity)');
});
