'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine');
const T = require('../turn');

function positions(g, faction) {
  return g.fleets.filter(f => f.owner === faction && f.hp > 0).map(f => `${f.id}:${f.q},${f.r}`).join('|');
}

test('7.0 legacy campaigns migrate to turn-based pacing and reopen planning', () => {
  const server = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
  const g = E.createGame(220071, [{ name: 'Migration', class: 'Vanguard' }]);
  g.rts.enabled = true; g.players[0].ready = true; E.upgrade(g);
  assert.equal(g.rts.enabled, false); assert.equal(g.players[0].ready, false);
  assert.match(server, /const allReady = \(\) => g\.players\.length > 0 && g\.players\.every\(p => !!p\.ready\)/);
  assert.match(server, /socket\.on\('endTurn'/);
});

test('6.1 hostile Choir fleets advance under hunt doctrine', () => {
  const g = E.createGame(12345);
  E.addPlayer(g, 'RTS TEST', 'Vanguard');
  g.factions.choir.doctrine = 'hunt';
  const lead=E.fleetOf(g,g.players[0]), scout=g.fleets.find(f=>f.owner==='choir'); scout.q=lead.q+4; scout.r=lead.r;
  const before = positions(g, 'choir');
  T.factionAct(g, 'choir');
  assert.notEqual(positions(g, 'choir'), before, 'Choir fleets should move toward player targets');
});

test('6.1 hostile Syndicate fleets are no longer forced to guard in early cycles', () => {
  const g = E.createGame(12345);
  E.addPlayer(g, 'RTS TEST', 'Vanguard');
  g.factions.syndicate.doctrine = 'raid';
  const lead=E.fleetOf(g,g.players[0]), scout=g.fleets.find(f=>f.owner==='syndicate'); scout.q=lead.q-4; scout.r=lead.r;
  const before = positions(g, 'syndicate');
  T.factionAct(g, 'syndicate');
  assert.notEqual(positions(g, 'syndicate'), before, 'Syndicate raiders should advance during the opening cycle');
});

test('7.0 captain UI has an explicit end-turn button and waiting states', () => {
  const html = fs.readFileSync(path.join(__dirname, '../public/play.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '../public/play.js'), 'utf8');
  assert.match(html, /id="endBtn" class="end-turn"[^>]*>END TURN/);
  assert.match(js, /socket\.emit\('endTurn'/);
  assert.match(js, /WAITING FOR/);
});

test('8.2 Home Assistant player panel uses a no-iframe standalone launch', () => {
  const panel = fs.readFileSync(path.join(__dirname, '../custom_components/starfall/www/starfall-player-panel.js'), 'utf8');
  assert.doesNotMatch(panel, /<iframe/i);
  assert.match(panel, /target=\"_blank\"/);
  assert.match(panel, /width:100%/);
});

test('6.1 mobile map has a dedicated non-collapsing canvas grid row', () => {
  const css = fs.readFileSync(path.join(__dirname, '../public/play.css'), 'utf8');
  assert.match(css, /#tab-map\{grid-template-rows:auto auto auto minmax\(180px,1fr\) auto!important\}/);
  assert.match(css, /\.mapwrap\{height:100%!important;min-height:180px!important;grid-row:4!important\}/);
});

test('7.0 a submitted strategic turn resolves once and restores player action points', () => {
  const g=E.createGame(700007,[{name:'Turn Captain',class:'Vanguard'}]);
  const p=g.players[0], fleet=E.fleetOf(g,p), before=g.turn;
  p.ready=true; fleet.mp=0; fleet.ap=0;
  T.resolveTurn(g,null,{enemies:true,world:true,narr:false});
  assert.equal(g.turn,before+1);
  assert.equal(p.ready,false);
  assert.equal(fleet.mp,fleet.move);
  assert.equal(fleet.ap,2);
  assert.equal(E.publicState(g).rts.mode,'turn-based');
});

test('7.0 server contains no autonomous RTS economy or AI timer', () => {
  const server=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8');
  assert.doesNotMatch(server,/rtsLast\s*=|rtsRegen\s*=|lastAiAt\s*\|\|\s*now\)\s*>=/);
  assert.match(server,/allReady\(\)\) await resolveNow\(\)/);
});
