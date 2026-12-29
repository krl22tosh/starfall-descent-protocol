'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
test('5.6 player dashboard is separate from the admin-only GM dashboard', () => {
  const setup = fs.readFileSync(path.join(root, 'custom_components/starfall/__init__.py'), 'utf8');
  const sensor = fs.readFileSync(path.join(root, 'custom_components/starfall/sensor.py'), 'utf8');
  const playerPanel = fs.readFileSync(path.join(root, 'custom_components/starfall/www/starfall-player-panel.js'), 'utf8');
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.match(setup, /frontend_url_path="starfall"[\s\S]*?require_admin=True/);
  assert.match(setup, /frontend_url_path="starfall-player"[\s\S]*?require_admin=False/);
  assert.match(sensor, /player_url.*\/player/);
  assert.match(playerPanel, /starfall-player-panel/);
  assert.match(playerPanel, /sensor\.starfall_game/);
  assert.match(server, /app\.get\('\/player'/);
});

test('5.7 city tap opens city slide-in; production queue reachable from it (12.37.0)', () => {
  const play = fs.readFileSync(path.join(root, 'public/play.js'), 'utf8');
  assert.match(play, /tappedCity[\s\S]*openCityDrawer\(tappedCity\.id\)/);
  assert.match(play, /cityDrawerTrain[\s\S]*openCityProduction\(col\.id\)/);
  assert.match(play, /TRAIN \/ BUILD UNITS/);
  assert.match(play, /data-city-unit/);
  assert.match(play, /send\('cityQueue',[\s\S]*item:`unit:/);
  assert.match(play, /TRAIN TROOPS & BUILD UNITS/);
});
test('5.7 tutorial explicitly teaches city production and the core play loop', () => {
  const play = fs.readFileSync(path.join(root, 'public/play.js'), 'utf8');
  assert.match(play, /5 · Build your civilization/);
  assert.match(play, /Automated Resource Extractors/);
  assert.match(play, /END TURN/);
  assert.match(play, /turn-based/);
});
test('5.7 Home Assistant integration still loads while the STARFALL server is offline', () => {
  const setup = fs.readFileSync(path.join(root, 'custom_components/starfall/__init__.py'), 'utf8');
  assert.match(setup, /await coordinator\.async_refresh\(\)/);
  assert.match(setup, /loading the integration offline and retrying in the background/);
  assert.match(setup, /STARFALL device loaded, but sidebar panel registration failed/);
});


test('7.0 player dashboard exposes deliberate turn-based command status', () => {
  const play = fs.readFileSync(path.join(root, 'public/play.js'), 'utf8');
  const engine = fs.readFileSync(path.join(root, 'engine.js'), 'utf8');
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.match(play, /END TURN →/);
  assert.match(engine, /rts: \{ enabled: false/);
  assert.match(server, /const allReady = \(\) => g\.players\.length > 0 && g\.players\.every\(p => !!p\.ready\)/);
  assert.match(server, /socket\.on\('endTurn'/);
  assert.match(server, /Turn-based simulation: nothing advances in the background/);
});

test('6.0 Home Assistant panels resolve suffixed sensor IDs and websocket registration is independent', () => {
  const setup = fs.readFileSync(path.join(root, 'custom_components/starfall/__init__.py'), 'utf8');
  const gm = fs.readFileSync(path.join(root, 'custom_components/starfall/www/starfall-panel.js'), 'utf8');
  const player = fs.readFileSync(path.join(root, 'custom_components/starfall/www/starfall-player-panel.js'), 'utf8');
  assert.match(setup, /websocket_registered/);
  assert.match(gm, /id\.startsWith\('sensor\.starfall_game'\)/);
  assert.match(player, /id\.startsWith\('sensor\.starfall_game'\)/);
});

test('6.3 player bridge is map-first with side command rails and narrow-screen drawers', () => {
  const html = fs.readFileSync(path.join(root, 'public/play.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'public/play.css'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'custom_components/starfall/www/starfall-player-panel.js'), 'utf8');
  assert.match(html, /id="leftRail" class="command-rail left-rail"/);
  assert.match(html, /id="rightRail" class="command-rail right-rail"/);
  assert.match(html, /id="map"/);
  assert.match(html, /id="openLeftRail"/);
  assert.match(html, /id="openRightRail"/);
  /* 12.37.0: drawers slide in/out collapsed by default at every width;
     map is hero (no permanent side columns). */
  assert.match(html, /window\.__sfDrawers=\{open,close,toggle\}/);
  const ui = fs.readFileSync(path.join(root, 'public/play-ui.css'), 'utf8');
  assert.match(ui, /#leftRail\{[^}]*transform:translateX\(-110%\)/);
  assert.match(ui, /#rightRail\{[^}]*transform:translateX\(110%\)/);
  assert.match(ui, /\.command-rail\.mobile-open\{transform:translateX\(0\)/);
  assert.match(css, /\.mapwrap\{position:absolute;inset:0/);
  assert.doesNotMatch(panel, /<iframe/i);
  assert.match(panel, /target=\"_blank\"/);
});

test('6.5 player action menu uses a readable labeled command tray instead of tiny floating buttons', () => {
  const play = fs.readFileSync(path.join(root, 'public/play.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'public/play.css'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'public/play.html'), 'utf8');
  assert.match(play, /map-action-menu/);
  assert.match(play, /map-action-grid/);
  assert.match(play, /map-action-close/);
  assert.doesNotMatch(play, /class="rb /);
  assert.match(css, /font-size:16px/);
  assert.match(css, /min-height:48px/);
  assert.match(css, /\.map-action-menu/);
  assert.match(html, /ZOOM IN/);
  assert.match(html, /MY FLEET/);
});


test('7.0 Empire and Intel are real scrollable destinations with working section shortcuts', () => {
  const html=fs.readFileSync(path.join(root,'public/play.html'),'utf8');
  const js=fs.readFileSync(path.join(root,'public/play.js'),'utf8');
  const css=fs.readFileSync(path.join(root,'public/play.css'),'utf8');
  for(const id of ['empireResearchPanel','empireRelicsPanel','empireCaptainPanel','empireDiplomacyPanel','empireColoniesPanel']) assert.match(html,new RegExp('id=\"'+id+'\"'));
  assert.match(js,/function navigateEmpireSection\(key\)/);
  assert.match(js,/container\.scrollTo\(\{top:Math\.max\(0,top\),behavior:'smooth'\}\)/);
  assert.match(css,/#tab-empire,#tab-log\{height:100%;min-height:0;overflow-y:auto/);
  assert.match(css,/\.tab#tab-log\.on\{display:block\}/);
});


test('7.1 main navigation explicitly activates Empire and Intel destinations', () => {
  const js=fs.readFileSync(path.join(root,'public/play.js'),'utf8');
  const html=fs.readFileSync(path.join(root,'public/play.html'),'utf8');
  assert.match(js,/function activateMainTab\(tab\)/);
  assert.match(js,/document\.addEventListener\('click',[\s\S]*?activateMainTab\(button\.dataset\.tab\)/);
  for(const tab of ['map','empire','log']) assert.match(html,new RegExp('data-tab="'+tab+'"'));
  assert.match(js,/function navigateEmpireSection\(key\)/);
  assert.match(js,/container\.scrollTo/);
});

test('7.1 every produced ship and ground unit has a distinct map silhouette', () => {
  // 12.33.0 Phase 5: silhouettes live in shared public/art.js (TV+phone),
  // not a parallel play.js hull table.
  const js=fs.readFileSync(path.join(root,'public/play.js'),'utf8');
  const ART=require('../public/art');
  const ids=['gunboat','frigate','destroyer','cruiser','carrier','dreadnought','command_vessel','supply_convoy','ancient_interceptor','settler','scout','explorer','rangers','marines','hero','mechs','artillery','miner','engineer','defense_engineer','beacon_tender'];
  const hulls=ids.map(id=>JSON.stringify(ART.unitArt(id).hull));
  assert.equal(new Set(hulls).size,ids.length,'every unit its own silhouette');
  assert.match(js,/f\.unitDesign\|\|f\.design\|\|f\.type/);
  assert.match(js,/ART\.drawUnit\(g, x, y/,'phone draws shared silhouettes');
});

test('7.2 captain flagships have class-specific hull designs for old and new saves', () => {
  const engine=fs.readFileSync(path.join(root,'engine.js'),'utf8');
  const play=fs.readFileSync(path.join(root,'public/play.js'),'utf8');
  assert.match(engine,/design: 'captain_ship'/);
  assert.match(engine,/Exactly one personal Captain Ship per civilization/);
  assert.match(engine,/extra\.design='commander_ship'/);
  const ART=require('../public/art'); // 12.33.0 shared silhouette table
  for(const id of ['flagship_vanguard','flagship_technician','flagship_infiltrator','flagship_medic','flagship_psion','flagship_builder','flagship_merchant','flagship_settler','flagship_scout','gunship']) assert.equal(ART.unitArt(id).id,id,id+' has its own hull');
  assert.match(play,/ART\.unitArt\(/,'phone resolves shared flagship art');
});

test('7.2 Fleet Tracker lists every owned unit and provides a locate action', () => {
  const play=fs.readFileSync(path.join(root,'public/play.js'),'utf8');
  const css=fs.readFileSync(path.join(root,'public/play.css'),'utf8');
  assert.match(play,/FLEET TRACKER/);
  assert.match(play,/const ownedUnits=S\.fleets\.filter\(x=>x\.owner==='terran'&&x\.playerId===me\.id\)/);
  assert.match(play,/data-locate-fleet/);
  assert.match(play,/centerOn\(target\.q,target\.r\)/);
  assert.match(play,/fleet\.id !== lastActiveFleetId/);
  assert.match(css,/\.fleet-tracker/);
});

test('7.2 all ground-unit classes have individual silhouettes', () => {
  const ART=require('../public/art'); // 12.33.0 shared silhouette table
  const ids=['scout','explorer','rangers','marines','hero','engineer','defense_engineer','beacon_tender','mechs','artillery','miner','settler'];
  const hulls=ids.map(id=>JSON.stringify(ART.unitArt({unitDesign:id,owner:'terran'}).hull));
  assert.equal(new Set(hulls).size,ids.length,'ground silhouettes individual');
});
