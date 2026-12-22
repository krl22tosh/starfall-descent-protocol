'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const E=require('../engine');
const Turn=require('../turn');

test('12.8.5 autonomous movement reaches an adjacent destination instead of stopping one hex short',()=>{
  const g=E.createGame(128501,[{name:'Movement Proof',class:'Scout'}]);
  const p=g.players[0],u=g.fleets.find(f=>f.playerId===p.id&&f.unitDesign==='settler');
  const dest=E.SF.neighbors(u.q,u.r).find(t=>g.tiles[E.SF.key(t.q,t.r)]?.t!=='hole'&&!g.fleets.some(f=>f!==u&&f.hp>0&&f.q===t.q&&f.r===t.r));
  assert.ok(dest,'adjacent traversable tile exists');
  const before={q:u.q,r:u.r};
  Turn.moveToward(g,u,dest,Math.max(1,u.move||1));
  assert.deepEqual({q:u.q,r:u.r},dest,'unit must occupy the destination hex');
  assert.notDeepEqual({q:u.q,r:u.r},before);
  assert.ok(g.fx.some(f=>f.type==='move'&&f.id===u.id),'movement event is emitted for the communal display');
});

test('12.8.5 communal display provides ten arrow-key navigable views without page scrolling',()=>{
  const html=fs.readFileSync(path.join(__dirname,'../public/browsertv.html'),'utf8');
  const js=fs.readFileSync(path.join(__dirname,'../public/tv.js'),'utf8');
  const css=fs.readFileSync(path.join(__dirname,'../public/browser-tv.css'),'utf8')+fs.readFileSync(path.join(__dirname,'../public/tv.css'),'utf8');
  assert.match(html,/id="tvViewDeck"/);
  assert.match(js,/const TV_VIEWS=\['GALAXY','EMPIRE','CITIES','CONSTRUCTION','RESEARCH','FLEETS','EXPLORATION','DIPLOMACY','LIVING COSMOS','CHRONICLE'\]/);
  assert.match(js,/e\.key==='ArrowLeft'.*tvView=.*%10/s);
  assert.match(css,/overflow:hidden!important/);
});

test('12.8.5 communal view exposes per-city construction and per-player technology progress',()=>{
  const js=fs.readFileSync(path.join(__dirname,'../public/tv.js'),'utf8');
  assert.match(js,/q\.progress\|\|0/);
  assert.match(js,/q\.required\|\|1/);
  assert.match(js,/p\.research\|\|0/);
  assert.match(js,/p\.techTree\?\.\[p\.researching\]/);
  assert.match(js,/tvView===3/);
  assert.match(js,/tvView===4/);
});

test('12.8.5 city buildings take production turns and materialize on their chosen hex',()=>{
  const g=E.createGame(128502,[{name:'Builder',class:'Vanguard'}]);const p=g.players[0];
  const center=Object.values(g.tiles).find(t=>t.t==='system');assert.ok(center);
  const c={id:'city-build-test',name:'Foundry Reach',q:center.q,r:center.r,kind:'rocky',pop:3,tier:1,hp:60,maxHp:60,ownerPid:p.id,capital:true,buildings:[],buildingLevels:{},buildingSites:[],queue:[],wonders:[]};g.colonies.push(c);
  const target=E.SF.neighbors(center.q,center.r).map(z=>g.tiles[E.SF.key(z.q,z.r)]).find(t=>t&&t.t!=='hole');assert.ok(target);target.own=`player:${p.id}`;
  const result=E.act(g,p,'cityConstruct',{colony:c.id,building:'lab',q:target.q,r:target.r});
  assert.equal(result.queued,true);assert.equal(c.buildings.includes('lab'),false);assert.equal(target.cityBuilding,undefined);
  for(let i=0;i<5&&c.queue.length;i++)Turn.produce(g);
  assert.ok(c.buildings.includes('lab'));assert.equal(target.cityBuilding.buildingId,'lab');assert.equal(c.buildingSites[0].q,target.q);assert.equal(c.buildingSites[0].r,target.r);
});
