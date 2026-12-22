'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const E=require('../engine');

test('11.2 new captains start with a flagship and a separately selected Settler Convoy, not a free city or envoy',()=>{
  const g=E.createGame(112001,[]),p=E.addPlayer(g,'First Captain','Vanguard',{});
  const flag=g.fleets.find(f=>f.id===p.fleetId),settler=g.fleets.find(f=>f.playerId===p.id&&f.unitDesign==='settler');
  assert.ok(flag); assert.ok(settler); assert.equal(p.activeFleetId,settler.id);
  assert.equal(g.colonies.filter(c=>c.ownerPid===p.id).length,0);
});

test('11.2 Settler Convoy can found on an adjacent unoccupied system and becomes a space-station stage',()=>{
  const g=E.createGame(112002,[]),p=E.addPlayer(g,'Pioneer','Vanguard',{});
  const settler=g.fleets.find(f=>f.playerId===p.id&&f.unitDesign==='settler');
  const site=Object.values(g.tiles).find(t=>t.t==='system'&&!(t.q===settler.q&&t.r===settler.r)&&!g.colonies.some(c=>c.q===t.q&&c.r===t.r)&&!g.strongholds.some(c=>c.q===t.q&&c.r===t.r));
  assert.ok(site); settler.q=site.q;settler.r=site.r;settler.ap=2;
  E.act(g,p,'colonize',{});
  const state=E.publicState(g),col=state.colonies.find(c=>c.ownerPid===p.id);
  assert.ok(col); assert.equal(col.tierName,'Orbital Space Station'); assert.equal(col.developmentStage,'space_station');
  assert.equal(g.fleets.some(f=>f.id===settler.id),false);
});

test('11.2 a destroyed Captain Ship remains unique and recoverable while the surviving settler expedition continues',()=>{
  const g=E.createGame(112003,[]),p=E.addPlayer(g,'Survivor','Scout',{});
  const flagship=g.fleets.find(f=>f.id===p.fleetId),settler=g.fleets.find(f=>f.playerId===p.id&&f.unitDesign==='settler');
  E.downFleet(g,flagship);
  assert.equal(flagship.hp,0);assert.equal(flagship.commander.recovering,true);
  assert.equal(g.fleets.filter(f=>f.playerId===p.id&&f.design==='captain_ship').length,1);
  assert.equal(p.fleetId,flagship.id);assert.ok(g.fleets.some(f=>f.id===p.activeFleetId&&f.hp>0),'another surviving command vessel remains active');assert.equal(p.captainShipLostAt,g.turn);
});

test('11.2 /play narrator has a dismiss control and first-settlement onboarding explains the two starting units',()=>{
  const html=fs.readFileSync(path.join(__dirname,'../public/play.html'),'utf8');
  const js=fs.readFileSync(path.join(__dirname,'../public/play.js'),'utf8');
  assert.match(html,/id="narrClose"/);assert.match(js,/narrClose/);
  assert.match(html,/expeditionStart/);assert.match(html,/There is no separate Envoy unit/);
  assert.match(js,/SELECT SETTLER TO FOUND HOME/);
});
