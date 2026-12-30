'use strict';
/* 12.34.0 — Civ VII Phase 6: HUD & minimap.
 * Slim top bar (cycle/era/galaxy+altitude/captain chips/doom edge),
 * edge icon rails, legacy side-column DOM removed (not CSS-hidden),
 * minimap (galaxy continent silhouettes, territory wash, viewport
 * rect, tap/D-pad jump, fogged distant smudges), bottom-right
 * minimap+ready/END TURN cluster on TV and phone, broadcast chrome
 * (galaxy/HUD/narration/ticker/minimap, no interactive chrome,
 * standby slate), phone minimap + long-press/pinch universe view,
 * D-pad navigable TV. Perf §4: HUD DOM writes diffed/throttled (one
 * innerHTML write site), minimap redraw on state/camera only with
 * baked masks reused, ≤3 fullscreen layers. Sound pill, advisor,
 * surge overlay, narration, QR join, DETAIL/profile/fps readout stay
 * accessible. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const ART = require('../public/art');
const E = require('../engine');
const { createTvHarness } = require('./helpers/tv-harness');

function recCtx() {
  let ops = 0; const images = [], texts = [], rects = [];
  const g = new Proxy({}, {
    get: (t, k) => {
      if (k === 'createLinearGradient' || k === 'createRadialGradient')
        return () => ({ addColorStop() {} });
      if (k === 'drawImage') return img => { ops++; images.push(img); };
      if (k === 'fillText') return txt => { ops++; texts.push(String(txt)); };
      if (k === 'fillRect' || k === 'strokeRect') return (x, y, w, h) => { ops++; rects.push([x, y, w, h]); };
      if (k === 'measureText') return txt => ({ width: String(txt).length * 6 });
      return () => { ops++; };
    },
    set: () => true
  });
  return { g, images, texts, rects, get ops() { return ops; } };
}
const fakeCanvas = () => (w, h) => {
  const c = { width: w, height: h, _g: recCtx() };
  c.getContext = () => c._g.g;
  return c;
};
function multiState(seed = 1234001) {
  const g = E.createGame(seed, [{ name: 'Karl', class: 'Vanguard' }], {});
  return E.publicState(g);
}

test('12.34.0 minimap model: continents, fogged smudges, territory, pips', () => {
  const S = multiState();
  assert.equal(S.universeMap.multi, true, 'multi-galaxy universe');
  /* campaign start has no colony/territory yet: seed both to exercise
     the wash + capital paths of the model */
  const home0 = S.universeMap.galaxies.find(g => g.role === 'home');
  S.colonies = [{ q: home0.centre.q, r: home0.centre.r, capital: true, tier: 3,
    ownerPid: S.players[0].id }];
  for (let dq = -2; dq <= 2; dq++)
    S.tiles[`${home0.centre.q + dq},${home0.centre.r}`] =
      { ...(S.tiles[`${home0.centre.q + dq},${home0.centre.r}`] || {}),
        o: 'player:' + S.players[0].id };
  const m = ART.minimapModel(S);
  assert.ok(m.galaxies.length >= 2, 'home + distant galaxies');
  const home = m.galaxies.find(g => g.role === 'home');
  assert.ok(home.discovered && home.cells.length > 40,
    `home silhouette cells (${home.cells.length})`);
  assert.ok(home.name, 'discovered galaxy named');
  const distant = m.galaxies.filter(g => !g.discovered);
  assert.ok(distant.length >= 1, 'undiscovered distant galaxies exist');
  for (const d of distant) {
    assert.equal(d.cells.length, 0, 'fogged: no silhouette shipped to minimap');
    assert.equal(d.name, null, 'fogged: no name (spoiler control)');
    assert.ok(d.smudgeR > 0, 'fogged: unresolved-signal smudge radius');
  }
  assert.ok(m.territory.length >= 1, 'territory wash cells present');
  assert.ok(m.capitals.length >= 1, 'capital star present');
  assert.ok(m.pips.length >= 1, 'flagship pip present');
  /* hex <-> minimap round trip */
  for (const [q, r] of [[0, 0], [42, 36], [80, 10], [10, 60]]) {
    const pt = ART.minimapPoint(q, r), back = ART.minimapHexAt(pt.x, pt.y);
    assert.deepEqual(back, { q, r }, `round trip ${q},${r}`);
  }
  const vp = ART.minimapViewport(.5, .5, .2, .15);
  [vp.x, vp.y, vp.w, vp.h].forEach((v, i) =>
    assert.ok(Math.abs(v - [.3, .35, .4, .3][i]) < 1e-9, `viewport[${i}]`));
  const clamped = ART.minimapViewport(0, 0, .2, .2);
  assert.ok(clamped.x >= 0 && clamped.y >= 0 && clamped.w > 0);
});

test('12.34.0 minimap bake: baked masks, sig gates rebake, cheap redraw', () => {
  const S = multiState(1234002);
  const bake = ART.bakeMinimap(S, fakeCanvas(), () => '#63eaff');
  assert.equal(bake.canvas.width, ART.MINIMAP.bakeW);
  assert.ok(bake.canvas._g.ops > 50, `silhouette bake ops (${bake.canvas._g.ops})`);
  assert.equal(ART.minimapSig(S), bake.sig, 'same state, same sig: no rebake');
  const S2 = JSON.parse(JSON.stringify(S));
  S2.fleets[0].q += 3;
  assert.notEqual(ART.minimapSig(S2), bake.sig, 'fleet move changes sig');
  /* redraw = one drawImage + viewport + few pips, no shadowBlur path */
  const c = recCtx();
  const ok = ART.drawMinimap(c.g, 240, 144, bake, {
    viewport: ART.minimapViewport(.4, .5, .15, .2),
    cursor: { x: .6, y: .4 }, labels: true });
  assert.equal(ok, true);
  assert.equal(c.images.length, 1, 'one baked-mask blit per redraw');
  assert.ok(c.ops < 60, `redraw ops bounded (${c.ops})`);
  assert.ok(c.texts.some(t => /UNRESOLVED SIGNAL/.test(t)),
    'fogged galaxy labelled as unresolved signal, not named');
  const tv = read('public/tv.js'), play = read('public/play.js');
  assert.match(tv, /mmViewKey/, 'TV minimap redraw gated on camera/state key');
  assert.match(play, /mmViewKey/, 'phone minimap redraw gated on camera/state key');
  assert.match(tv, /return mmBake\.canvas/, 'TV reuses the one bake canvas');
  assert.match(play, /return mmBake\.canvas/, 'phone reuses the one bake canvas');
});

test('12.34.0 slim top bar + edge rails + side column removed', () => {
  for (const page of ['public/index.html', 'public/browsertv.html']) {
    const html = read(page);
    assert.doesNotMatch(html, /id="side"/, `${page}: no legacy side column DOM`);
    assert.doesNotMatch(html, /id="campaign"|id="research"|id="factions"|id="crew"|id="comms"|id="loopCard"|id="cosmosTv"/,
      `${page}: no side-card DOM at all`);
    for (const id of ['topbar', 'turn', 'captainChips', 'eraName', 'galaxyBox',
      'galaxyName', 'altitudeLbl', 'doom', 'edgeRail', 'railView', 'railDeck',
      'railJoin', 'railLegend', 'dispBtn', 'dispPanel', 'dispState',
      'brCluster', 'minimapBtn', 'minimap', 'turnState', 'lobby', 'railHud', 'tvViewDeck',
      'narration', 'ticker', 'surgeTv', 'subtitle'])
      assert.ok(html.includes(`id="${id}"`), `${page} #${id}`);
  }
  const css = read('public/tv-ui.css');
  const phase6 = css.slice(css.lastIndexOf('12.34.0 Civ VII Phase 6'));
  assert.match(phase6, /#topbar\{height:clamp\(44px,5\.6vh,64px\)/,
    'top bar ≤6% of screen height');
  assert.match(phase6, /#edgeRail\{[^}]*position:fixed;left:10px/,
    'left edge icon rail');
  assert.match(phase6, /\.rail-lbl\{[^}]*opacity:0/,
    'rail labels hidden until focus/hover');
  assert.match(phase6, /#brCluster\{[^}]*right:[^}]*bottom:/,
    'bottom-right minimap+ready cluster');
  assert.doesNotMatch(read('public/index.html') + read('public/browsertv.html'), /JOIN THE CREW|PLAYER \+ GM/,
    '12.37.0: persistent join QR banners removed');
  assert.doesNotMatch(css, /#side/, 'no dead side-column CSS');
  const tv = read('public/tv.js');
  assert.doesNotMatch(tv, /sideVisible|renderLoopCard/, 'no side-column code');
  assert.match(tv, /updateAltitude/, 'galaxy + altitude indicator wired');
  assert.match(tv, /UNIVERSE VIEW|GALAXY VIEW|ACTION VIEW/);
  assert.match(tv, /END TURN · WAITING/, 'TV cluster mirrors who holds the turn');
});

test('12.34.0 HUD DOM writes diffed/throttled, no innerHTML per emit', () => {
  const tv = read('public/tv.js');
  const writes = tv.match(/\.innerHTML\s*=/g) || [];
  assert.equal(writes.length, 1,
    `exactly one innerHTML write site (the diffed setHTML), got ${writes.length}`);
  assert.match(tv, /function setHTML\(id, html\) \{[^}]*hudCache\.get\(k\) === html\) return;/s,
    'setHTML writes only on change');
  assert.match(tv, /function setText\(id, txt\) \{[^}]*hudCache\.get\(id\) === v\) return;/s,
    'setText writes only on change');
  assert.match(tv, /function scheduleHud\(\) \{[\s\S]{0,300}120 - \(now - lastHudAt\)/,
    'hud coalesced to at most one pass per 120ms');
  assert.match(tv, /statDirty = true; scheduleHud\(\);/,
    'state emit schedules, never rebuilds HUD inline');
  /* harness: repeated identical states do not churn captain chips */
  const S = multiState(1234003);
  const h = createTvHarness(S);
  h.sendState(S); h.frames(3);
  const chips1 = h.elements.get('captainChips').innerHTML;
  assert.match(chips1, /Karl/, 'captain chip rendered');
  h.sendState(S); h.frames(3);
  assert.equal(h.elements.get('captainChips').innerHTML, chips1,
    'identical emit: chips untouched');
  assert.match(h.elements.get('turnState').textContent, /END TURN/,
    'ready cluster populated');
  assert.ok(h.elements.get('galaxyName').textContent.length > 2,
    'galaxy name in top bar');
});

test('12.34.0 D-pad minimap: focus, aim, jump; tap jump; rails focusable', () => {
  const S = multiState(1234004);
  const h = createTvHarness(S);
  h.sendState(S); h.frames(5);
  const btn = h.elements.get('minimapBtn');
  btn.dispatch('focus');
  const before = { ...h.sb.__tv.mmCursor };
  assert.ok(before && before.x >= 0 && before.x <= 1, 'cursor seeded at viewport centre');
  /* 12.39.0 Karl Shield trap: arrows alone must NOT aim/trap — OK enters aim first */
  btn.dispatch('keydown', { key: 'ArrowRight', preventDefault() {} });
  assert.equal(h.sb.__tv.mmCursor.x, before.x, 'arrow without aim does not move cursor (focus can leave)');
  h.sb.__mmAim(true);
  btn.dispatch('keydown', { key: 'ArrowRight', preventDefault() {} });
  btn.dispatch('keydown', { key: 'ArrowDown', preventDefault() {} });
  const aimed = h.sb.__tv.mmCursor;
  assert.ok(aimed.x > before.x && aimed.y > before.y, 'arrows aim the minimap cursor in aim mode');
  assert.equal(h.sb.__tvBack(), true, 'Back escapes minimap aim');
  assert.equal(h.sb.__tv.mmAiming, false, 'aim off after Back');
  h.sb.__mmAim(true);
  const camBefore = { x: h.sb.__tv.cam.tx, y: h.sb.__tv.cam.ty };
  btn.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  const camAfter = { x: h.sb.__tv.cam.tx, y: h.sb.__tv.cam.ty };
  assert.ok(camAfter.x !== camBefore.x || camAfter.y !== camBefore.y,
    'OK jumps the camera to the aimed hex');
  assert.ok(h.sb.__tv.cam.hold > 0, 'jump holds framing before director resumes');
  /* tap/click jump path exists and is broadcast-guarded */
  const tv = read('public/tv.js');
  assert.match(tv, /minimapJump\(\(e\.clientX - r\.left\) \/ r\.width/,
    'tap/click on minimap jumps');
  assert.match(tv, /if \(BROADCAST\) return;/, 'broadcast minimap is not interactive');
  assert.match(tv, /mmFocused\|\|\(document\.activeElement/,
    'view-deck arrows yield while minimap/rail focused');
  const html = read('public/index.html');
  assert.match(html, /<button id="minimapBtn" type="button"/, 'minimap is a real focusable button');
  assert.match(html, /<button id="railView" type="button"/, 'rail buttons focusable');
});

test('12.34.0 broadcast chrome: composed frame, no interactive chrome, standby', () => {
  const css = read('public/broadcast.css');
  const phase6 = css.slice(css.lastIndexOf('12.34.0 Phase 6 broadcast'));
  for (const sel of ['#edgeRail', '#unitLegend', '#council'])
    assert.ok(phase6.includes(`html.sf-broadcast-mode ${sel}`),
      `broadcast hides ${sel}`);
  assert.match(phase6, /#brCluster \{[^}]*pointer-events: none/,
    'minimap cluster present but non-interactive in capture');
  for (const sel of ['#browserTvFullscreen', '#joinPanel', '#appPanel',
    '#soundGate', '#soundPill', '#tvViewDeck', '.sf3d-toggle',
    '#dispBtn', '#dispPanel'])
    assert.ok(css.includes(`html.sf-broadcast-mode ${sel}`),
      `broadcast hides ${sel}`);
  assert.match(css, /html\.sf-broadcast-mode #topbar,\nhtml\.sf-broadcast-mode #bottom \{\n  display: flex !important;/,
    'slim HUD + narration/ticker stay in the broadcast picture');
  assert.match(css, /STANDBY — AWAITING CAPTAINS/, 'standby slate, never blank');
  assert.match(css, /#broadcastBug/, 'LIVE bug remains the only broadcast overlay');
  const tv = read('public/tv.js');
  assert.match(tv, /document\.body\.classList\.add\('narr-live'\)/,
    'narration dims ticker: one lower-third at a time');
});

test('12.34.0 phone minimap + universe gesture + END TURN cluster', () => {
  const html = read('public/play.html'), js = read('public/play.js'),
    css = read('public/play.css');
  assert.match(html, /id="phoneCluster"/);
  assert.match(html, /id="phoneMinimapBtn" type="button"/);
  assert.match(html, /id="phoneMinimap" width="480" height="288"/);
  assert.match(html, /id="endBtn" class="end-turn"/, 'END TURN stays bottom-right bar');
  assert.match(html, /id="commandDeck"/, 'advisor command deck kept');
  const phase6 = css.slice(css.lastIndexOf('12.34.0 Civ VII Phase 6'));
  assert.match(phase6, /#phoneCluster\{[^}]*right:8px;bottom:8px/,
    'minimap bottom-right of map, above END TURN');
  assert.match(js, /function drawPhoneMinimap\(force\)/, 'phone minimap draws baked masks');
  assert.match(js, /minimapJumpPhone\(\(e\.clientX - r\.left\) \/ r\.width/,
    'tap minimap = camera jump');
  assert.match(js, /holdT = setTimeout\(\(\) => \{ held = true; universeView\(\);/,
    'long-press minimap = universe view');
  assert.match(js, /Math\.max\(universeFitSize\(\), Math\.min\(ART\.PHONE_MAX_HEX, pinch\.size/,
    'pinch out past galaxy zoom reaches universe altitude');
  assert.match(js, /if \(inUniverseView\(\)\) \{[\s\S]{0,400}ART\.drawMinimap\(g,/,
    'universe altitude draws baked silhouettes, not per-hex detail');
  assert.match(js, /if \(inUniverseView\(\)\) view\.size = ART\.phoneDefaultHexSize\(CW, CH\);/,
    'minimap jump from universe lands at galaxy zoom');
});

test('12.34.0 kept accessible: sound pill, surge, QR, DETAIL/fps readout', () => {
  const tv = read('public/tv.js');
  assert.match(tv, /ensureSoundPill/, 'sound pill kept');
  assert.match(tv, /left:4\.6rem;bottom:1\.2rem/,
    'sound pill clear of the minimap cluster');
  assert.match(tv, /renderSurge/, 'surge overlay kept');
  assert.doesNotMatch(tv, /joinPanel|appPanel|join-open/,
    '12.37.0: no persistent join banners in TV code');
  assert.match(tv, /joinManual/, 'rail JOIN opens join overlay on demand (click-button join)');
  assert.match(tv, /DETAIL \$\{detail\}/, 'DETAIL readout kept');
  assert.match(tv, /FPS/, 'fps readout kept');
  assert.match(tv, /LAYERS \$\{layerCount\(\)\}/, 'layer count readout kept (≤3 budget)');
  assert.match(tv, /function layerCount\(\) \{[\s\S]{0,300}return n;/,
    'layer counter intact');
  const play = read('public/play.js');
  assert.match(play, /advisor/, 'phone advisor kept');
});

test('12.34.0 TV harness: minimap + HUD live through frames, no throw', () => {
  const S = multiState(1234005);
  const h = createTvHarness(S, { width: 1280, height: 720 });
  h.sendState(S);
  h.frames(30);
  assert.ok(h.log.ops > 100, `map renders (${h.log.ops} ops)`);
  assert.match(h.elements.get('turnState').textContent, /END TURN|WAITING|READY/);
  assert.ok(['UNIVERSE VIEW', 'GALAXY VIEW', 'ACTION VIEW']
    .includes(h.elements.get('altitudeLbl').textContent),
    `altitude label: ${h.elements.get('altitudeLbl').textContent}`);
  /* second state (turn advance) still fine */
  const S2 = JSON.parse(JSON.stringify(S)); S2.turn += 1;
  h.sendState(S2); h.frames(10);
  assert.equal(h.elements.get('turn').textContent, String(S2.turn).padStart(2, '0'));
});

test('12.34.0 versions track across server and apps', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.39.0');
  for (const mod of ['android', 'androidtv']) {
    const gradle = read(`${mod}/app/build.gradle`);
    assert.match(gradle, /versionName '12\.39\.0'/, mod);
    assert.match(gradle, /versionCode 12390/, mod);
  }
});
