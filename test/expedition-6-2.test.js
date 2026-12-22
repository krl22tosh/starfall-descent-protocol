'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine');
const T = require('../turn');

test('6.2 new captains begin with a flagship and settler but no owned city', () => {
  const g = E.createGame(620001, [{ name: 'Pioneer', class: 'Vanguard' }]);
  const p = g.players[0];
  assert.equal(g.colonies.some(c => c.ownerPid === p.id), false);
  assert.ok(g.fleets.some(f => f.id === p.fleetId && f.owner === 'terran' && f.playerId === p.id));
  assert.ok(g.fleets.some(f => f.owner === 'terran' && f.playerId === p.id && f.unitDesign === 'settler' && f.hp > 0));
  const ship = g.fleets.find(f => f.id === p.fleetId);
  const nearbyNodes = Object.values(g.tiles).filter(t => t.res && ['system','asteroid'].includes(t.t) && E.SF.dist(t,ship) <= 4);
  assert.ok(nearbyNodes.length > 0, 'starting region should offer nearby strategic deposits');
  const hint=E.publicState(g).players[0].settlementHint;
  assert.ok(hint && hint.nearbyNodes>0, 'captain should receive a recommended nearby settlement with resource nodes');
  assert.notDeepEqual([hint.q,hint.r],[ship.q,ship.r], 'recommended colony site must not be underneath the flagship');
  const mineable=Object.values(g.tiles).filter(t=>['system','asteroid'].includes(t.t));
  const deposits=mineable.filter(t=>t.res);
  assert.ok(deposits.length/mineable.length<0.30,'resource deposits should be uncommon rather than spread across most mineable tiles');
  assert.ok(deposits.every(t=>t.resStock>0),'new resource nodes should have finite starting reserves');
});

test('8.0 resource production is automated by claimed-hex extractor structures', () => {
  const server = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
  const engine = fs.readFileSync(path.join(__dirname, '../engine.js'), 'utf8');
  const turn = fs.readFileSync(path.join(__dirname, '../turn.js'), 'utf8');
  const play=fs.readFileSync(path.join(__dirname,'../public/play.js'),'utf8');
  assert.doesNotMatch(server,/minerLogistics/);
  assert.doesNotMatch(turn,/function minerLogistics/);
  assert.match(engine,/Automated Resource Extractor/);
  assert.match(engine,/buildStructure/);
  assert.match(play,/AUTOMATED RESOURCE NETWORK/);
  assert.match(play,/buildStructure/);
});

test('6.4 hostile factions cannot damage the expeditionary start during the opening twelve cycles', () => {
  const turn = fs.readFileSync(path.join(__dirname, '../turn.js'), 'utf8');
  assert.match(turn, /hostile && g\.turn >= 13/);
  assert.match(turn, /hostile && g\.turn < 13/);
});

test('8.2 Home Assistant player panel launches the full console without an iframe', () => {
  const panel = fs.readFileSync(path.join(__dirname, '../custom_components/starfall/www/starfall-player-panel.js'), 'utf8');
  assert.doesNotMatch(panel, /<iframe/i);
  assert.match(panel, /target=\"_blank\"/);
  assert.match(panel, /width:100%/);
});

test('6.2 touch map uses canvas-relative pointer coordinates and larger hit targets', () => {
  const play = fs.readFileSync(path.join(__dirname, '../public/play.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '../public/play.css'), 'utf8');
  assert.match(play, /const localPoint = e =>/);
  assert.match(css, /min-height:44px/);
  assert.match(css, /\.mapbtns\{position:absolute;z-index:8/);
});

test('6.2 first colonization creates the player capital only when the settler founds a world', () => {
  const g = E.createGame(620005, [{ name: 'Founding', class: 'Settler' }]);
  const p = g.players[0], settler = g.fleets.find(f => f.playerId === p.id && f.unitDesign === 'settler');
  const site = Object.values(g.tiles).find(t => t.t === 'system' && g.explored[E.SF.key(t.q,t.r)] &&
    !g.colonies.some(c => c.q === t.q && c.r === t.r) && !g.strongholds.some(c => c.q === t.q && c.r === t.r) && E.SF.dist(settler,t) >= 2);
  assert.ok(site);
  settler.q = site.q; settler.r = site.r; p.activeFleetId = settler.id;
  E.act(g,p,'colonize',{});
  const capital = g.colonies.find(c => c.ownerPid === p.id);
  assert.ok(capital);
  assert.equal(capital.capital,true);
  assert.ok(capital.buildings.includes('shipyard'));
  assert.equal(g.fleets.some(f => f.id === settler.id),false);
});

test('8.0 automated extractors harvest finite deposits without mining units', () => {
  const g = E.createGame(620006, [{ name: 'Hauler', class: 'Technician' }]);
  const p = g.players[0], flagship = E.fleetOf(g,p);
  const city = {id:'test-mining-city',name:'Hauler Port',q:flagship.q+1,r:flagship.r,kind:'rocky',pop:2,hp:80,maxHp:80,buildings:['shipyard'],wonders:[],capital:true,ownerPid:p.id,queue:[]};
  g.colonies.push(city);E.computeTerritory(g);
  const node=Object.values(g.tiles).find(t=>t.own===`player:${p.id}`&&t.t!=='hole'&&!g.colonies.some(c=>c.q===t.q&&c.r===t.r));assert.ok(node);
  node.t='asteroid';node.res='titanium';node.resStock=36;flagship.q=node.q;flagship.r=node.r;flagship.ap=2;
  E.act(g,p,'buildStructure',{structure:'extractor',q:node.q,r:node.r});
  assert.equal(node.structure.id,'extractor');
  const before=p.civ.stockpiles.titanium||0;g.turn=2;T.produce(g);
  assert.equal(p.civ.stockpiles.titanium,before+1);assert.equal(node.resStock,35);
  assert.throws(()=>E.act(g,p,'buildMine'),/retired/);
});

test('6.3.1 an expedition without a founded colony is not an automatic defeat', () => {
  const g = E.createGame(631001, [{ name: 'Still Exploring', class: 'Vanguard' }]);
  assert.equal(g.hasFoundedColony, false);
  T.checkEnd(g);
  assert.equal(g.phase, 'play');
  assert.equal(g.victory, null);
});

test('6.3.1 early save repair restores both expeditionary starting units', () => {
  const g = E.createGame(631002, [{ name: 'Restored', class: 'Scout' }]);
  const p = g.players[0];
  g.fleets = g.fleets.filter(f => f.playerId !== p.id);
  E.upgrade(g);
  const flagship = g.fleets.find(f => f.playerId === p.id && f.id === p.fleetId && f.hp > 0);
  const settler = g.fleets.find(f => f.playerId === p.id && f.unitDesign === 'settler' && f.hp > 0);
  assert.ok(flagship, 'missing captain flagship should be restored');
  assert.ok(settler, 'missing settler convoy should be restored');
  assert.equal(g.colonies.some(c => c.ownerPid === p.id), false);
});

test('6.3.1 defeat still occurs after a founded civilization loses every colony', () => {
  const g = E.createGame(631003, [{ name: 'Last Colony', class: 'Vanguard' }]);
  g.hasFoundedColony = true;
  g.colonies = g.colonies.filter(c => c.ownerPid !== g.players[0].id);
  T.checkEnd(g);
  assert.equal(g.phase, 'defeat');
});
