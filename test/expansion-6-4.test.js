'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const T = require('../turn');

test('6.4 galaxy is four times the previous playable area and has a much deeper frontier', () => {
  assert.equal(E.SF.W, 120);
  assert.equal(E.SF.H, 72);
  const g=E.createGame(640001,[{name:'Frontier',class:'Vanguard'}]);
  assert.equal(Object.keys(g.tiles).length,8640);
  assert.ok(Object.values(g.tiles).filter(t=>t.t==='system').length>=650);
  assert.ok(Object.values(g.tiles).filter(t=>t.a).length>=130);
});

test('6.4 new captains begin well inside neutral space, far from rival strongholds', () => {
  const g=E.createGame(640002,[{name:'Settler One',class:'Vanguard'},{name:'Settler Two',class:'Scout'}]);
  for(const p of g.players){
    const f=E.fleetOf(g,p);
    const nearest=Math.min(...g.strongholds.map(s=>E.SF.dist(f,s)));
    assert.ok(nearest>=20,`starting fleet should be at least 20 hexes from rivals (got ${nearest})`);
  }
  const a=E.fleetOf(g,g.players[0]),b=E.fleetOf(g,g.players[1]);
  assert.ok(E.SF.dist(a,b)>=14,'co-op captains receive separated starting regions');
});

test('6.4 rival AI cannot pursue globally known player coordinates without sensor contact', () => {
  const g=E.createGame(640003,[{name:'Hidden Colony',class:'Vanguard'}]);
  const before=g.fleets.filter(f=>f.owner==='choir').map(f=>[f.q,f.r]);
  g.factions.choir.doctrine='hunt';
  T.factionAct(g,'choir');
  const after=g.fleets.filter(f=>f.owner==='choir').map(f=>[f.q,f.r]);
  assert.deepEqual(after,before,'distant Choir fleets should not know where the player is');
});

test('6.4 map supports cursor-anchored mouse wheel zoom and pinch touch', () => {
  const fs=require('node:fs');
  const js=fs.readFileSync(require('node:path').join(__dirname,'../public/play.js'),'utf8');
  assert.match(js,/cv\.addEventListener\('wheel'/);
  assert.match(js,/passive:false/);
  assert.match(js,/pinch && pts\.size === 2/);
});

test('6.4 ion storms cannot damage player fleets during the protected opening', () => {
  const fs=require('node:fs'), path=require('node:path');
  const turn=fs.readFileSync(path.join(__dirname,'../turn.js'),'utf8');
  assert.match(turn,/g\.turn < 13 && f\.owner === 'terran'/);
  assert.match(turn,/hostile && g\.turn >= 13/);
});


test('6.4 director target orders cannot bypass faction sensor detection', () => {
  const g=E.createGame(640004,[{name:'Off-grid',class:'Vanguard'}]);
  const p=g.players[0], f=E.fleetOf(g,p), colony={id:'far-colony',name:'Far Colony',q:f.q,r:f.r,pop:2,hp:80,maxHp:80,buildings:[],ownerPid:p.id};
  g.colonies.push(colony); g.factions.choir.doctrine='raid'; g.factions.choir.target=colony.id;
  const before=g.fleets.filter(x=>x.owner==='choir').map(x=>[x.q,x.r]);
  T.factionAct(g,'choir');
  const after=g.fleets.filter(x=>x.owner==='choir').map(x=>[x.q,x.r]);
  assert.deepEqual(after,before,'an unseen explicit target must not reveal a remote colony to the AI');
});

test('6.4 the Leviathan countdown leaves a longer civilization-building window', () => {
  const standard=E.createGame(640005,[{name:'Long Game',class:'Vanguard'}]);
  const quick=E.createGame(640006,[{name:'Quick Game',class:'Vanguard'}],{mode:'quick'});
  assert.equal(standard.doom.turn,45);
  assert.equal(quick.doom.turn,30);
});

test('6.4 first enemy sensor acquisition creates a clear player alert', () => {
  const g=E.createGame(640007,[{name:'Detected',class:'Vanguard'}]);
  const lead=E.fleetOf(g,g.players[0]), scout=g.fleets.find(f=>f.owner==='choir');
  scout.q=lead.q+4; scout.r=lead.r; g.factions.choir.doctrine='hunt';
  T.factionAct(g,'choir');
  assert.ok(g.log.some(x=>/sensors have detected Detected/i.test(x.text)));
  assert.ok(g.fx.some(x=>x.type==='banner'&&x.text==='HOSTILE SENSOR CONTACT'));
});

test('6.4 migration extends an unspawned legacy countdown but leaves an active Leviathan alone', () => {
  const legacy=E.createGame(640008,[{name:'Migrated',class:'Vanguard'}]);
  legacy.rulesVersion=631; legacy.doom.turn=20; E.upgrade(legacy);
  assert.equal(legacy.doom.turn,45);
  const active=E.createGame(640009,[{name:'Already Hunted',class:'Vanguard'}]);
  active.rulesVersion=631; active.doom.turn=20; active.doom.spawned=true; E.upgrade(active);
  assert.equal(active.doom.turn,20);
});
