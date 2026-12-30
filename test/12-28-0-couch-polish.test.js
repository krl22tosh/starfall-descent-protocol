'use strict';
/* 12.28.0 couch polish — Karl: DirectCast channel blank, mini-games
   "actual games not just buttons to press", TV app lagging/blurry/blocky. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const MG = require('../public/minigames');
const SG = require('../surge');

test('12.28.0 broadcast shows galaxy+HUD+narration, hides deck, standby slate', () => {
  const css = read('public/broadcast.css');
  assert.match(css, /sf-broadcast-mode #tvViewDeck/, 'view deck hidden in broadcast');
  assert.match(css, /sf-broadcast-mode #topbar,\s*\nhtml\.sf-broadcast-mode #bottom \{\s*\n\s*display: flex !important;/,
    'top HUD + narration footer stay in the broadcast picture');
  assert.doesNotMatch(css, /sf-broadcast-mode #lobby,\n/, 'lobby no longer blanket-hidden');
  assert.match(css, /sf-broadcast-mode #lobby\.on/, 'standby slate when no state/captains');
  assert.match(css, /STANDBY — AWAITING CAPTAINS/);
  assert.match(read('public/tv.css'), /#tvViewDeck:empty\{display:none!important\}/,
    'empty deck never renders as a bar');
  const tv = read('public/tv.js');
  assert.match(tv, /if\(BROADCAST\|\|!S\|\|!deckOpen\)\{setHTML\('tvViewDeck',''\);return;\}/, /* 12.37.0 deck collapsed by default */
    'deck not populated in broadcast / without state');
});

test('12.28.0 every surge variant maps to a real mechanic with instructions', () => {
  assert.deepEqual(Object.keys(MG.MECHANICS).sort(), [...SG.VARIANTS].sort());
  for (const v of SG.VARIANTS) {
    assert.equal(SG.CHALLENGES[v].mechanic, MG.MECHANICS[v], `${v} mechanic agrees client/server`);
    assert.ok(SG.CHALLENGES[v].howto.length > 10, `${v} howto`);
    assert.ok(MG.HOWTO[MG.MECHANICS[v]], `${v} client howto`);
  }
  const play = read('public/play.js');
  assert.match(play, /SFMinigames\.createGame\(sg\.variant/, 'phone builds the canvas game');
  assert.match(play, /sg\.variant!=='strategy'/, 'strategy vote keeps its buttons');
  assert.doesNotMatch(play, /SYSTEM CALL/, 'no more press-the-called-button UI');
  assert.match(read('public/play.html'), /\/minigames\.js/, 'minigames script loaded');
});

test('12.28.0 mini-game scoring helpers: needle, lanes, tuning', () => {
  assert.equal(MG.needleHit(0.6, { lo: 0.55, hi: 0.8 }), true);
  assert.equal(MG.needleHit(0.9, { lo: 0.55, hi: 0.8 }), false);
  assert.equal(MG.needleHit(0.55, { lo: 0.55, hi: 0.8 }), true, 'zone edge counts');
  assert.equal(MG.laneCollides(1, 0.84, { lane: 1, y: 0.86 }), true);
  assert.equal(MG.laneCollides(0, 0.84, { lane: 1, y: 0.84 }), false, 'other lane is safe');
  assert.equal(MG.laneCollides(1, 0.84, { lane: 1, y: 0.5 }), false, 'not arrived yet');
  assert.equal(MG.tuneInBand(0.52, 0.5, 0.07), true);
  assert.equal(MG.tuneInBand(0.7, 0.5, 0.07), false);
  assert.equal(MG.createGame('strategy'), null, 'strategy is not a canvas game');
  assert.equal(MG.createGame('reactor').mechanic, 'needle');
  assert.equal(MG.createGame('navigation').mechanic, 'lanes');
  assert.equal(MG.createGame('decryption').mechanic, 'tune');
});

test('12.28.0 surge server contract unchanged, mechanic exposed publicly', () => {
  const E = require('../engine');
  const g = E.createGame(42, []);
  E.addPlayer(g, 'Karl', 'Vanguard');
  const s = SG.start(g, 'bulwark', { variant: 'reactor' });
  assert.ok(s, 'surge starts');
  assert.equal(s.need, 10, 'need = sequence.length*2');
  assert.equal(s.endAt - s.startAt, 18000, '18s window');
  const pub = SG.publicState(s);
  assert.equal(pub.challenge.mechanic, 'needle');
  assert.match(pub.challenge.howto, /needle/);
  s.startAt = Date.now() - 1; s.endAt = Date.now() + 18000; s.status = 'live';
  const pid = g.players[0].id;
  SG.choose(g, pid, s.sequence[s.step]); // a game HIT beat
  assert.equal(s.progress, 1);
  SG.choose(g, pid, 'not-the-expected-system'); // a game MISS beat
  assert.equal(s.errors, 1);
  assert.equal(s.progress, 1, 'miss does not erase team progress');
});

test('12.28.0 TV perf: 2D default in TV app, MEDIUM start, quality gates layers', () => {
  const d3 = read('public/starfall3d.js');
  // 12.28.2: profile-aware default — lean TV app 2D, Shield-class 3D.
  assert.match(d3, /resolveMode\(savedMode, TIER\)/,
    '3D overlay default follows device profile');
  assert.match(d3, /api\.setQuality/, 'quality can stop/slow mesh rebuilds');
  assert.match(d3, /meshState!==state/, '12.29.0: mesh rebuilds on state change only, never per frame');
  assert.doesNotMatch(d3, /\[Infinity,100,32\]/, 'per-frame rebuild interval is gone');
  const tv = read('public/tv.js');
  assert.match(tv, /resolveQuality\(pref\.gfx, typeof PROFILE/, 'auto quality starts at device profile');
  assert.match(tv, /STARFALL_SPACEFX\.setEnabled\(qLevel > 0\)/, 'LOW stops backdrop shader');
  assert.match(tv, /STARFALL_3D\.setQuality\(qLevel,/, 'quality+tier gate the overlay');
  assert.match(tv, /QLV\[qLevel\]\.statViewThrottle/, 'crisp-layer throttle per quality budget');
  assert.match(tv, /pooledCanvas/, 'static layer canvases pooled');
  assert.doesNotMatch(tv, /sideVisible/, '12.34.0: side column gone, nothing to rebuild'); assert.match(tv, /scheduleHud/, 'HUD writes throttled/coalesced');
  assert.match(read('public/spacefx.js'), /api\.setEnabled/, 'spacefx can be disabled');
});

test('12.28.0 versions track across server and apps', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.39.0');
  for (const mod of ['android', 'androidtv']) {
    const gradle = read(`${mod}/app/build.gradle`);
    assert.match(gradle, /versionName '12\.39\.0'/, mod);
    assert.match(gradle, /versionCode 12390/, mod);
  }
});
