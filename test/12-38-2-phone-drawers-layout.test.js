/* 12.38.2 — Karl phone 412x915: COMMAND/ORDERS still showed nothing,
   minimap over buttons, UNIT CMD/FOLLOW clipped, ADVISOR over ZOOM.
   Root cause: closed-state drawer transforms are ID selectors and
   outranked the class-level .mobile-open transform, so an "open"
   drawer stayed off-canvas (live headless: left x=-399, right x=+448
   after a real tap). These tests pin the specificity fix and the
   phone-portrait geometry lanes; the live tap proof is in the PR. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('12.39.0 version everywhere', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.39.0');
  for (const g of ['android/app/build.gradle', 'androidtv/app/build.gradle']) {
    assert.match(read(g), /versionCode 12390/);
    assert.match(read(g), /versionName '12\.39\.0'/);
  }
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'CHANGELOG-12.38.2.md')));
});

test('drawer open state wins at ID specificity (the actual root cause)', () => {
  const css = read('public/play-ui.css');
  // Closed state: off-canvas ID rules (kept).
  assert.match(css, /#leftRail\{[^}]*transform:translateX\(-110%\)/);
  assert.match(css, /#rightRail\{[^}]*transform:translateX\(110%\)/);
  // Open state MUST also be ID-level or the closed transform wins and
  // the drawer renders off-screen while reporting itself open.
  assert.match(css,
    /#leftRail\.mobile-open,html\[data-surface\] #rightRail\.mobile-open\{transform:translateX\(0\);visibility:visible;pointer-events:auto\}/,
    'open transform stated at ID specificity for both drawers');
  // Handler binding intact: buttons toggle, UNIT CMD opens right drawer.
  const html = read('public/play.html'), js = read('public/play.js');
  assert.match(html, /getElementById\('openLeftRail'\)\?\.addEventListener\('click',\(\)=>toggle\('left'\)\)/);
  assert.match(html, /getElementById\('openRightRail'\)\?\.addEventListener\('click',\(\)=>toggle\('right'\)\)/);
  assert.match(js, /\$\('unitCommandBtn'\)\?\.addEventListener\('click',\(\)=>openDrawer\('right','unitCommandDock'\)\)/);
});

test('412px portrait lanes: advisor/minimap/legend/right-rail cannot overlap', () => {
  const css = read('public/play-ui.css');
  const phone = css.slice(css.indexOf('12.38.2 phone portrait layout'));
  assert.ok(phone.length > 500, 'phone layout block present');
  // Right rail: fixed 66px column (labels wrap, no 78px min-width clip),
  // height capped above the minimap corner, scrolls instead of sliding under.
  assert.match(phone, /\.mapbtns\{[^}]*width:66px[^}]*max-height:calc\(100% - 92px\)[^}]*overflow-y:auto/);
  assert.match(phone, /\.mapbtns button\{width:66px;min-width:66px;max-width:66px;height:46px/);
  assert.match(phone, /\.mapbtns button span\{font-size:9px[^}]*white-space:normal/);
  // Geometry at 412px: rail occupies x=338..404 (66 + 8 right inset);
  // advisor right:82 ends at x=330, an 8px gap — ZOOM stays uncovered.
  assert.match(phone, /#commandDeck\{top:62px;left:8px;right:82px/);
  assert.match(phone, /#commandDeck\.advisor-hidden\{left:auto;right:82px;top:62px\}/);
  assert.ok(412 - 82 < 412 - 8 - 66, 'advisor right edge clears the rail');
  // Minimap shrunk to 104 (x=300..404); legend reserves that corner:
  // max-width calc(100% - 128px) ends at x<=292, left of the minimap.
  assert.match(phone, /#phoneCluster\{width:104px;right:8px;bottom:8px/);
  assert.match(phone, /\.maplegend\{[^}]*max-width:calc\(100% - 128px\)/);
  assert.ok(8 + (412 - 128) < 412 - 8 - 104, 'legend right edge clears the minimap');
  // COMMAND/ORDERS row stays above the advisor card.
  assert.match(phone, /\.map-mobile-rails\{top:8px;left:8px;right:auto;gap:6px;z-index:70\}/);
  // Minimap label fits the shrunk box.
  assert.match(read('public/play.js'), /'UNIVERSE · TAP'/);
  assert.doesNotMatch(read('public/play.js'), /HOLD = UNIVERSE/);
});

test('mobile surface re-asserts the same lanes (mobile.css loads last)', () => {
  const css = read('public/mobile.css');
  const tail = css.slice(css.indexOf('12.38.2'));
  assert.match(tail, /\[data-surface="mobile"\] \.mapbtns\{top:8px!important;right:8px!important;width:66px/);
  assert.match(tail, /\[data-surface="mobile"\] #phoneCluster\{width:104px/);
  assert.match(tail, /\[data-surface="mobile"\] #commandDeck\{top:62px;left:8px;right:82px/);
});

test('siblings keep their handlers: GUIDE, DETAIL, FOLLOW, ADVISOR, HIDE HUD', () => {
  const js = read('public/play.js'), html = read('public/play.html');
  assert.match(js, /\$\('tileGuide'\)\.onclick = \(\) => openSheet\('GALAXY MAP · HEX & ICON GUIDE'/);
  assert.match(html, /id="detailToggle"[^>]*>DETAIL: FLAT/);
  assert.match(js, /\$\('followToggle'\)\?\.addEventListener\('click'/);
  assert.match(js, /\$\('deckHide'\)\.onclick/);
  assert.match(js, /\$\('deckReopen'\)\.onclick/);
  assert.match(js, /\$\('hudToggle'\)\?\.addEventListener\('click'/);
  // HIDE HUD still leaves COMMAND/ORDERS reachable (12.38.1 kept).
  assert.match(read('public/play-ui.css'), /body\.hud-hidden \.map-mobile-rails\{display:flex!important\}/);
});
