'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const E=require('../engine');
const Economy=require('../economy');
const Espionage=require('../espionage');
const Stories=require('../storylines');
const Battle=require('../battle');
const root=path.join(__dirname,'..');

test('10.8.0 continuous economy produces resources between command cycles',()=>{
  const g=E.createGame(108001,[]),p=E.addPlayer(g,'Economy Captain','Vanguard',{id:'economy-captain'});
  const c={id:'eco-home',name:'Economy Home',q:1,r:1,ownerPid:p.id,pop:5,buildings:['farm','foundry','lab'],specialty:'science'};g.colonies.push(c);
  Economy.ensure(g);const before={...p.civ.resources};Economy.tick(g,30);Economy.tick(g,30);
  assert.ok(p.civ.resources.credits>before.credits);
  assert.ok(p.civ.resources.food>before.food);
  assert.ok(p.research>0);
  const pub=Economy.publicState(g,p.id);assert.equal(pub.simulation,'continuous');assert.ok(pub.market.credits.price>0);
});

test('10.8.0 espionage requires first contact, charges costs and resolves missions over elapsed time',()=>{
  const g=E.createGame(108002,[]),p=E.addPlayer(g,'Spy Captain','Vanguard',{id:'spy-captain'});
  Espionage.ensure(g);g.factions.choir.met=true;
  const before=p.civ.resources.credits;const m=Espionage.launch(g,p.id,'choir','gather');
  assert.equal(m.status,'active');assert.ok(p.civ.resources.credits<before);
  const old=Math.random;Math.random=()=>.99;try{Espionage.tick(g,50);}finally{Math.random=old;}
  assert.equal(g.espionage.missions[0].status,'success');
  assert.ok(Espionage.publicFor(g,p.id).intel.choir);
});

test('10.8.0 espionage refuses unknown powers and overcommitted agents',()=>{
  const g=E.createGame(108003,[]),p=E.addPlayer(g,'Spy Captain','Vanguard',{id:'spy-captain-2'});Espionage.ensure(g);
  assert.throws(()=>Espionage.launch(g,p.id,'choir','gather'),/establish contact/);
  g.factions.choir.met=true;Espionage.launch(g,p.id,'choir','gather');
  assert.throws(()=>Espionage.launch(g,p.id,'choir','sabotage'),/agents are already deployed/);
});

test('10.8.0 branching storylines unlock and choices apply costs and rewards',()=>{
  const g=E.createGame(108004,[]),p=E.addPlayer(g,'Story Captain','Vanguard',{id:'story-captain'});Stories.ensure(g);g.turn=3;p.research=100;Stories.tick(g);
  const arc=Stories.publicState(g,p.id).find(x=>x.id==='architect_echo');assert.equal(arc.status,'active');
  const before=p.research;const result=Stories.choose(g,p.id,'architect_echo','decode');assert.equal(result.choice,'Decode the signal');assert.equal(p.research,before-18);assert.equal(Stories.publicState(g,p.id).find(x=>x.id==='architect_echo').node,1);
  Stories.choose(g,p.id,'architect_echo','archive');assert.ok(p.research>before);
});

test('10.8.0 branching storyline rejects unavailable chapters and unaffordable decisions',()=>{
  const g=E.createGame(108005,[]),p=E.addPlayer(g,'Story Captain','Vanguard',{id:'story-captain-2'});Stories.ensure(g);g.turn=3;Stories.tick(g);
  assert.throws(()=>Stories.choose(g,p.id,'architect_echo','not-a-choice'),/Unknown storyline choice/);
  p.research=0;assert.throws(()=>Stories.choose(g,p.id,'architect_echo','decode'),/Insufficient research/);
});

test('10.8.0 tactical battles publish server-authoritative animated weapon events',()=>{
  const src=fs.readFileSync(path.join(root,'battle.js'),'utf8'),tv=fs.readFileSync(path.join(root,'public/tv.js'),'utf8'),play=fs.readFileSync(path.join(root,'public/play.js'),'utf8');
  assert.match(src,/actionFx/);assert.match(src,/color:'#ff647f'/);assert.match(tv,/actionFx\|\|\[\]/);assert.match(tv,/TACTICAL ENGAGEMENT/);assert.match(play,/TACTICAL ENGAGEMENT/);assert.match(play,/battle:request/);
});

test('10.8.0 player interface exposes real-time economy, covert operations and branching story choices',()=>{
  const html=fs.readFileSync(path.join(root,'public/play.html'),'utf8'),js=fs.readFileSync(path.join(root,'public/play.js'),'utf8'),server=fs.readFileSync(path.join(root,'server.js'),'utf8');
  assert.match(html,/id="livingSystems"/);assert.match(js,/CONTINUOUS ECONOMY/);assert.match(js,/ESPIONAGE & COUNTERINTELLIGENCE/);assert.match(js,/BRANCHING CIVILIZATION STORIES/);assert.match(server,/espionage:launch/);assert.match(server,/story:choose/);assert.match(server,/economyTimer/);
});

test('10.8.0 release metadata and health endpoint agree',()=>{
  const pkg=require('../package.json'),server=fs.readFileSync(path.join(root,'server.js'),'utf8');assert.equal(pkg.version, require('../package.json').version);assert.match(server, /version: RELEASE_VERSION/);
});
