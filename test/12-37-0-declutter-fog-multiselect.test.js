/* 12.37.0 — Karl declutter batch: slide-in drawers collapsed by default,
   compact top-right advisor, Unit Command under Guide, city slide-in
   with research, black-space star fog, join QR banners removed
   (click-button join kept), DECK works, DETAIL actually switches,
   multi-unit select + server-validated group move/plot. Every menu
   hideable via buttons/sidebars; map maximal. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const E = require('../engine');

test('12.37.1 version everywhere', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.37.1');
  for (const g of ['android/app/build.gradle', 'androidtv/app/build.gradle']) {
    assert.match(read(g), /versionCode 12371/);
    assert.match(read(g), /versionName '12\.37\.1'/);
  }
});

/* ── group move/plot: server-validated formation ── */
function groupGame() {
  const g = E.createGame(1237001, [{ name: 'Group Captain', class: 'Vanguard' }], {});
  const p = g.players[0];
  const flag = g.fleets.find(x => x.id === p.fleetId);
  const empty = (q, r) => {
    const t = g.tiles[`${q},${r}`];
    return t && t.t !== 'hole' && !g.fleets.some(x => x.hp > 0 && !x.embarkedOn && x.q === q && x.r === r)
      && !g.strongholds.some(x => x.q === q && x.r === r)
      && !g.colonies.some(c => c.q === q && c.r === r);
  };
  const spot = E.SF.ring(flag.q, flag.r, 2).find(h => empty(h.q, h.r) && E.SF.dist(h, flag) === 2);
  assert.ok(spot, 'open hex two away for second unit');
  const wing = { ...flag, id: 'group-wing', name: 'Wing Ship', q: spot.q, r: spot.r, mp: 6, move: 6, cargo: [], orders: { mode: 'none', route: [] } };
  flag.mp = 6; flag.move = 6;
  g.fleets.push(wing);
  const target = E.SF.ring(flag.q, flag.r, 3).find(h => empty(h.q, h.r)
    && E.SF.neighbors(h.q, h.r).filter(n => empty(n.q, n.r)).length >= 3);
  assert.ok(target, 'open destination with formation room');
  return { g, p, flag, wing, target };
}

test('group plot: distinct formation hexes, standing path orders, one unit on target', () => {
  const { g, p, flag, wing, target } = groupGame();
  const r = E.act(g, p, 'groupMove', { ids: [flag.id, wing.id], q: target.q, r: target.r, mode: 'plot' });
  assert.equal(r.group.mode, 'plot');
  assert.equal(r.group.assignments.length, 2);
  const dests = r.group.assignments.map(a => `${a.destination.q},${a.destination.r}`);
  assert.equal(new Set(dests).size, 2, 'formation hexes distinct (no stacking)');
  assert.ok(dests.includes(`${target.q},${target.r}`), 'one unit takes the target hex');
  for (const u of [flag, wing]) {
    const a = r.group.assignments.find(x => x.id === u.id);
    if (a.arrived) { assert.deepEqual({ q: u.q, r: u.r }, a.destination, `${u.name} already on its formation hex`); continue; }
    assert.equal(u.orders.mode, 'path', `${u.name} has standing path order`);
    assert.deepEqual(u.orders.target, a.destination);
  }
});

test('group move: both units advance this cycle, final hexes distinct, MP spent', () => {
  const { g, p, flag, wing, target } = groupGame();
  const before = [flag, wing].map(u => ({ q: u.q, r: u.r, mp: u.mp }));
  const r = E.act(g, p, 'groupMove', { ids: [flag.id, wing.id], q: target.q, r: target.r, mode: 'move' });
  assert.equal(r.group.assignments.length, 2);
  const finals = [flag, wing].map(u => `${u.q},${u.r}`);
  assert.equal(new Set(finals).size, 2, 'no stacking after group move');
  [flag, wing].forEach((u, i) => {
    assert.ok(E.SF.dist(u, target) <= E.SF.dist(before[i], target), `${u.name} no farther from target`);
    if (u.q !== before[i].q || u.r !== before[i].r) assert.ok(u.mp < before[i].mp, `${u.name} spent MP`);
  });
  assert.ok(finals.includes(`${target.q},${target.r}`), 'closest unit reaches target hex');
});

test('group validation: foreign/single/bad destination rejected, nothing moves', () => {
  const { g, p, flag, wing, target } = groupGame();
  const foe = { ...wing, id: 'group-foe', owner: 'choir', playerId: null };
  g.fleets.push(foe);
  const pos = () => [flag, wing].map(u => `${u.q},${u.r}`).join('|');
  const start = pos();
  assert.throws(() => E.act(g, p, 'groupMove', { ids: [flag.id], q: target.q, r: target.r, mode: 'move' }), /at least two/);
  assert.throws(() => E.act(g, p, 'groupMove', { ids: [flag.id, foe.id], q: target.q, r: target.r, mode: 'move' }), /operational unit you own/);
  assert.throws(() => E.act(g, p, 'groupMove', { ids: [flag.id, wing.id], q: 9999, r: 9999, mode: 'move' }), /traversable destination/);
  assert.throws(() => E.act(g, p, 'groupMove', { ids: [flag.id, wing.id], q: target.q, r: target.r, mode: 'teleport' }), /move or plot/);
  assert.equal(pos(), start, 'failed validation moves nothing');
});

/* ── player UI: drawers, advisor, unit command, city, hideable menus ── */
test('play: drawers slide in/out collapsed by default, map hero, exit X', () => {
  const html = read('public/play.html'), css = read('public/play-ui.css'), js = read('public/play.js');
  assert.equal((html.match(/class="rail-close"/g) || []).length, 2, 'both drawers carry exit X');
  assert.match(css, /12\.37\.0 declutter/);
  assert.match(css, /#leftRail\{[^}]*transform:translateX\(-110%\)/, 'left drawer off-canvas by default');
  assert.match(css, /#rightRail\{[^}]*transform:translateX\(110%\)/, 'right drawer off-canvas by default');
  assert.match(css, /\.command-rail\.mobile-open\{transform:translateX\(0\)/, 'drawer slides in');
  assert.match(css, /#tab-map>\.mapwrap\{position:absolute;inset:0/, 'map fills the tab (hero)');
  assert.match(html, /window\.__sfDrawers=\{open,close,toggle\}/, 'drawer API wired');
  assert.match(js, /openDrawer\('right', 'unitCommandDock'\)/, 'selecting a unit auto-opens slide-in');
});

test('play: advisor compact top-right + hideable; Unit Command under Guide', () => {
  const html = read('public/play.html'), css = read('public/play-ui.css'), js = read('public/play.js');
  const guide = html.indexOf('id="tileGuide"'), unit = html.indexOf('id="unitCommandBtn"');
  assert.ok(guide > -1 && unit > guide, 'Unit Command button underneath Guide');
  assert.ok(html.indexOf('id="detailToggle"') > unit, 'DETAIL button in map column');
  assert.match(css, /#commandDeck\{position:absolute;[^}]*top:[^}]*right:74px/, 'advisor compact top-right');
  assert.match(js, /deckHide/, 'advisor hide X');
  assert.match(js, /deckReopen/, 'advisor reopen chip');
  assert.match(js, /hudToggle/, 'HIDE HUD toggle');
  assert.match(css, /body\.hud-hidden #commandDeck/, 'HUD hide gives map maximal space');
});

test('play: city slide-in includes research; multi-select group orders wired', () => {
  const html = read('public/play.html'), js = read('public/play.js');
  assert.match(html, /id="cityDrawerPanel"/, 'city panel inside right drawer');
  assert.match(html, /id="unitCommandDock"/, 'unit dock inside drawer');
  assert.ok(html.indexOf('id="cityDrawerPanel"') > html.indexOf('id="rightRail"'), 'city panel in right rail');
  assert.match(js, /function openCityDrawer/, 'city opens slide-in');
  assert.match(js, /cityResearchChoice/, 'research option in city slide-in');
  assert.match(js, /send\('research', \{ tech: id \}\)/, 'research begins from slide-in');
  assert.match(js, /multiSelectMode/, 'multi-select mode');
  assert.match(js, /send\('groupMove'/, 'group order sent to server');
  assert.match(js, /MOVE GROUP HERE/, 'radial group move');
  assert.match(js, /PLOT GROUP HERE/, 'radial group plot');
});

/* ── fog: black space with stars, no wash ── */
test('fog: black space with stars on phone + TV, entities gated', () => {
  const play = read('public/play.js'), tv = read('public/tv.js');
  for (const [name, src] of [['play', play], ['tv', tv]]) {
    assert.match(src, /12\.37\.0 fog \(Karl\): black space with stars/, `${name} fog comment`);
    assert.match(src, /fillStyle = '#000308'/, `${name} fog opaque black`);
  }
  assert.doesNotMatch(tv, /hsla\(\$\{gal\.hue\},70%,32%/, 'no galaxy silhouette wash in fog');
  assert.doesNotMatch(play, /#02060ecc/, 'no translucent grey wash on phone');
  assert.match(tv, /strongholds\.forEach\(s => \{ if \(!ghosts\[s\.id\] && s\.seen !== false && vis\.has/, 'TV strongholds fog-gated');
  assert.match(tv, /colonies\.forEach\(c => \{ if \(!ghosts\[c\.id\] && vis\.has/, 'TV colonies fog-gated');
  assert.match(play, /strongholds\.filter\(sh=>sh\.seen&&vis\.has/, 'phone strongholds fog-gated');
});

/* ── TV: join banners gone, DECK works, DETAIL switches, menus hideable ── */
test('TV: join QR banners removed, click-button join kept', () => {
  for (const page of ['public/index.html', 'public/browsertv.html']) {
    const html = read(page);
    assert.doesNotMatch(html, /JOIN THE CREW|PLAYER \+ GM|id="joinPanel"|id="appPanel"/, page);
    assert.match(html, /id="railJoin"/, `${page} JOIN button kept`);
    assert.match(html, /id="lobbyClose"/, `${page} join overlay exit X`);
    assert.match(html, /id="tvViewDeck"/, `${page} DECK root present (Shield page bug)`);
    assert.match(html, /id="railHud"/, `${page} HIDE HUD rail button`);
    assert.match(html, /id="dispDetail"/, `${page} DETAIL in display panel`);
  }
  const tv = read('public/tv.js');
  assert.doesNotMatch(tv, /joinPanel|appPanel|join-open/, 'no banner code');
  assert.match(tv, /joinManual = !joinManual/, 'JOIN toggles overlay');
  assert.match(tv, /lobby \|\| joinManual/, 'overlay only pre-join or on demand');
});

test('TV: DECK collapsed by default, opens/cycles/closes; DETAIL switches everywhere', () => {
  const tv = read('public/tv.js'), d3 = read('public/starfall3d.js');
  assert.match(tv, /deckOpen=false/, 'deck collapsed by default');
  assert.match(tv, /if \(!deckOpen\) deckOpen = true; else tvView = \(tvView \+ 1\) % 10/, 'DECK opens then cycles');
  assert.match(tv, /deckClose/, 'deck exit X');
  assert.match(tv, /else if \(deckOpen\)/, 'Back/Escape closes deck');
  assert.match(d3, /const effective = \(\) => detail === 'diorama';/,
    'DETAIL choice is the gate (no tier/quality veto)');
  assert.doesNotMatch(d3, /quality === 2 && tier === 'high'/, 'old Shield+HIGH gate gone');
  assert.match(d3, /getElementById\('detailToggle'\)/, 'adopts page DETAIL button');
  assert.match(read('public/play.html'), /device-profile\.js[\s\S]*starfall3d\.js/,
    'phone loads device profile before 3D');
  assert.match(read('public/play.html'), /class="mapwrap" id="mapwrap"/,
    'phone 3D parent id exists (DETAIL init bug)');
});
