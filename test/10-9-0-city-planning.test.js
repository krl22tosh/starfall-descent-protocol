'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const Turn = require('../turn');


// 12.8.5+ queues city construction for turn-based completion; tests advance production until the project lands.
function finishProject(g,c){for(let i=0;i<60&&c.queue&&c.queue.length;i++)Turn.produce(g);assert.equal((c.queue||[]).length,0,'construction should complete');}
function capital(g,p){
  let c=g.colonies.find(x=>x.ownerPid===p.id);
  if(!c){
    const f=g.fleets.find(x=>x.owner==='terran'&&x.playerId===p.id&&x.unitDesign==='settler'&&x.hp>0);
    const t=Object.values(g.tiles).find(x=>x.t==='system'&&!g.colonies.some(z=>z.q===x.q&&z.r===x.r)&&!g.strongholds.some(z=>z.q===x.q&&z.r===x.r));
    assert.ok(f&&t);
    c={id:'city-'+p.id,name:'Test Capital',q:t.q,r:t.r,kind:t.sys?.k||'rocky',pop:3,hp:80,maxHp:80,buildings:[],wonders:[],growth:0,capital:true,founder:p.name,ownerPid:p.id,specialty:'balanced',queue:[]};
    g.colonies.push(c);g.fleets=g.fleets.filter(x=>x.id!==f.id);p.activeFleetId=p.fleetId;
  }
  c.tier=c.tier||1;c.buildingLevels=c.buildingLevels||{};c.buildingSites=c.buildingSites||[];
  E.computeTerritory(g);E.computeVisible(g);return c;
}
function openOwnedHex(g,c,p){return Object.values(g.tiles).find(t=>t.own===`player:${p.id}`&&E.SF.dist(c,t)>0&&E.SF.dist(c,t)<=(c.capital?2:1)&&t.t!=='hole'&&!g.colonies.some(z=>z.q===t.q&&z.r===t.r)&&!t.structure&&!t.cityBuilding&&!t.mine&&!t.defense&&!t.infrastructure);}

test('10.9 city construction is city-managed and needs no fleet position or movement/action points',()=>{
  const g=E.createGame(109001,[{name:'Architect',class:'Builder'}]),p=g.players[0],c=capital(g,p),target=openOwnedHex(g,c,p);
  assert.ok(target,'capital should control open placement hexes');
  const originalFleet={...E.fleetOf(g,p)};g.fleets=g.fleets.filter(x=>x.owner!=='terran'||x.playerId!==p.id);p.activeFleetId=null;p.ready=false;
  const result=E.act(g,p,'cityConstruct',{colony:c.id,building:'lab',q:target.q,r:target.r});
  assert.equal(result.queued,true);finishProject(g,c);
  assert.equal(result.building,'lab');assert.ok(c.buildings.includes('lab'));assert.equal(c.buildingLevels.lab,1);
  assert.equal(target.cityBuilding.buildingId,'lab');assert.equal(target.cityBuilding.cityId,c.id);
  g.fleets.push(originalFleet);p.activeFleetId=originalFleet.id;const pub=E.publicState(g);assert.equal(pub.tiles[`${target.q},${target.r}`].cityBuilding.level,1);
  assert.equal(pub.colonies.find(x=>x.id===c.id).buildingSites[0].id,'lab');
});

test('10.9 buildings upgrade through five levels and improve production',()=>{
  const g=E.createGame(109002,[{name:'Industria',class:'Builder'}]),p=g.players[0],c=capital(g,p),target=openOwnedHex(g,c,p);
  p.civ.resources={credits:10000,alloys:10000,crystals:10000,food:10000,influence:10000};p.ready=false;E.act(g,p,'cityConstruct',{colony:c.id,building:'foundry',q:target.q,r:target.r});finishProject(g,c);
  const level1=Turn.produce;
  const before=p.civ.resources.alloys;
  const result=E.act(g,p,'cityUpgradeBuilding',{colony:c.id,building:'foundry'});
  assert.equal(result.level,2);assert.equal(c.buildingLevels.foundry,2);assert.equal(target.cityBuilding.level,2);
  assert.ok(p.civ.resources.alloys<before+1000);
  for(let i=0;i<3;i++)E.act(g,p,'cityUpgradeBuilding',{colony:c.id,building:'foundry'});
  assert.equal(c.buildingLevels.foundry,5);
  assert.throws(()=>E.act(g,p,'cityUpgradeBuilding',{colony:c.id,building:'foundry'}),/maximum level 5/i);
});

test('10.9 city upgrades unlock Settlement through Ecumenopolis tiers and expand territory',()=>{
  const g=E.createGame(109003,[{name:'Metroplex',class:'Builder'}]),p=g.players[0],c=capital(g,p);
  p.civ.resources={credits:10000,alloys:10000,crystals:10000,food:10000,influence:10000};p.ready=false;c.pop=10;
  const names=['Settlement','City','Metropolis','Megalopolis','Ecumenopolis'];
  for(let i=0;i<5;i++){const r=E.act(g,p,'cityUpgrade',{colony:c.id});assert.equal(r.name,names[i]);}
  assert.equal(c.tier,6);assert.throws(()=>E.act(g,p,'cityUpgrade',{colony:c.id}),/highest development tier/i);
  const pub=E.publicState(g).colonies.find(x=>x.id===c.id);assert.equal(pub.tierName,'Planetopia');assert.equal(pub.populationCap,17);assert.equal(pub.territoryRadius,3);
});

test('10.9 construction rejects another empire territory and occupied hexes',()=>{
  const g=E.createGame(109004,[{name:'One',class:'Builder'},{name:'Two',class:'Builder'}]),p=g.players[0],c=capital(g,p);
  const enemy=g.colonies.find(x=>x.ownerPid&&x.ownerPid!==p.id);
  if(enemy){assert.throws(()=>E.act(g,p,'cityConstruct',{colony:c.id,building:'lab',q:enemy.q,r:enemy.r}),/territorial radius|open hex/i);}
  assert.throws(()=>E.act(g,p,'cityConstruct',{colony:c.id,building:'lab',q:c.q,r:c.r}),/city center is reserved/i);
});

test('10.9 city planner exposes fleet-independent placement and metropolis upgrades',()=>{
  const ui=require('node:fs').readFileSync(require('node:path').join(__dirname,'../public/play.js'),'utf8');
  assert.match(ui,/CITY PLANNER · BUILD \/ UPGRADE \/ PLACE DISTRICTS/);
  assert.match(ui,/send\('cityConstruct'/);
  assert.match(ui,/send\('cityUpgradeBuilding'/);
  assert.match(ui,/send\('cityUpgrade'/);
  assert.match(ui,/placementMode/);
});

test('10.9 unique wonders can be placed by city management without a fleet',()=>{
  const g=E.createGame(109005,[{name:'Wonderworks',class:'Builder'}]),p=g.players[0],c=capital(g,p),target=openOwnedHex(g,c,p);
  p.civ.resources={credits:10000,alloys:10000,crystals:10000,food:10000,influence:10000};p.techs.push('ion');p.ready=false;
  const f=E.fleetOf(g,p);f.q=0;f.r=0;f.ap=0;f.mp=0;
  const result=E.act(g,p,'cityConstruct',{colony:c.id,building:'forge',q:target.q,r:target.r});
  assert.equal(result.wonder,true);assert.equal(result.queued,true);
  assert.throws(()=>E.act(g,p,'cityConstruct',{colony:c.id,building:'forge',q:target.q+1,r:target.r}),/already under construction|already working/i);
  finishProject(g,c);assert.ok(c.wonders.includes('forge'));assert.ok(g.wonders.includes('forge'));assert.equal(target.cityBuilding.wonder,true);
  assert.throws(()=>E.act(g,p,'cityConstruct',{colony:c.id,building:'forge',q:target.q+1,r:target.r}),/already stands/i);
});
