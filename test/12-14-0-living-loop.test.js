'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const Turn = require('../turn');
const Directives = require('../directives');
const Crew = require('../crew');
const Training = require('../training');
const Pacing = require('../pacing');
const Personality = require('../personality');
const SF = E.SF;
const H = () => ({ log: E.log, fx: E.fx, gainXp: E.gainXp, explore: E.explore, score: E.civilizationScore });

function city(g,p){
  let c=g.colonies.find(x=>x.ownerPid===p.id);
  if(!c){const f=g.fleets.find(x=>x.owner==='terran'&&x.playerId===p.id&&x.unitDesign==='settler'&&x.hp>0);
    const t=Object.values(g.tiles).find(x=>x.t==='system'&&!g.colonies.some(z=>z.q===x.q&&z.r===x.r));
    c={id:'city-'+p.id,name:'City '+p.name,q:t.q,r:t.r,kind:t.sys?.k||'rocky',pop:5,hp:80,maxHp:80,buildings:[],wonders:[],growth:0,capital:true,founder:p.name,ownerPid:p.id,specialty:'balanced',queue:[],tier:1,buildingLevels:{},buildingSites:[]};
    g.colonies.push(c);if(f)g.fleets=g.fleets.filter(x=>x.id!==f.id);}
  E.computeTerritory(g);E.computeVisible(g);return c;
}
function two(seed){const g=E.createGame(seed,[{name:'Ann',class:'Builder'},{name:'Bo',class:'Vanguard'}]);g.players.forEach(p=>city(g,p));return{g,a:g.players[0],b:g.players[1]};}
const bump=(g,p,metric,n)=>{({explored:()=>{g.playerExplored=g.playerExplored||{};g.playerExplored[p.id]=g.playerExplored[p.id]||{};const o=g.playerExplored[p.id],k0=Object.keys(o).length;for(let i=0;i<n;i++)o['7000,'+(k0+i)]=1;},builds:()=>{p.builds+=n;},techs:()=>{for(let i=0;i<n;i++)p.techs.push('x'+Math.random());},kills:()=>{p.kills+=n;},territory:()=>{p.civ.territory=(p.civ.territory||0)+n;},founded:()=>{p.founded+=n;},anoms:()=>{p.anoms+=n;}})[metric]();};

test('12.14 directive reroll: first per cycle is free, a second costs influence, done slots refuse',()=>{
  const {g,a}=two(141001);Directives.refill(g,a);const before=a.dir.slots[1].id;
  const r=E.act(g,a,'directiveReroll',{slot:1});assert.equal(r.paid,false);assert.notEqual(a.dir.slots[1].id,before);assert.equal(a.dir.totals.rerolled,1);
  a.civ.resources.influence=0;assert.throws(()=>E.act(g,a,'directiveReroll',{slot:0}),/costs 10 influence/);
  a.civ.resources.influence=50;const r2=E.act(g,a,'directiveReroll',{slot:0});assert.equal(r2.paid,true);assert.equal(a.civ.resources.influence,40);
  a.dir.slots[2].done=true;assert.throws(()=>E.act(g,a,'directiveReroll',{slot:2}),/already complete/);
  assert.throws(()=>E.act(g,a,'directiveReroll',{slot:9}),/Choose one/);
  g.turn++;assert.equal(Directives.view(g,a).rerollFree,true);
});

test('12.14 telemetry counters track issued, expired and opened',()=>{
  const {g,a}=two(141002);Directives.refill(g,a);assert.equal(a.dir.totals.issued,3);
  g.turn+=9;Directives.tick(g,H());assert.ok(a.dir.totals.expired>=1);a.dir.caches=1;Directives.open(g,a,H());assert.equal(a.dir.totals.opened,1);
});

test('12.14 crew goal pools every captain\'s progress and rewards the whole crew; chained goals raise the streak',()=>{
  const {g,a,b}=two(141003);const goal=Crew.view(g,a).goal;assert.ok(goal&&goal.target>=2);
  const m=Crew.ensure(g).goal.metric;bump(g,a,m,Math.ceil(goal.target/2));assert.equal(Crew.view(g,a).goal.done,false);bump(g,b,m,Math.ceil(goal.target/2)+1);
  const c0={a:Directives.ensure(a).caches,b:Directives.ensure(b).caches};const ev=Crew.check(g,H());
  assert.equal(ev.filter(e=>e.kind==='crewGoal').length,2);assert.ok(Directives.ensure(a).caches>c0.a&&Directives.ensure(b).caches>c0.b);assert.equal(g.crew.streak,1);
  g.turn++;Crew.tick(g,H());assert.equal(Crew.view(g,a).goal.done,false);assert.equal(Crew.view(g,a).goal.progress,0);
});

test('12.14 a lapsed crew goal resets the crew streak',()=>{
  const {g,a}=two(141004);Crew.view(g,a);g.crew.streak=3;g.turn=g.crew.goal.expires+1;Crew.tick(g,H());assert.equal(g.crew.streak,0);assert.equal(g.crew.totals.goalsFailed,1);
});

test('12.14 rivalry race: first to the target wins big, others are paid by progress; solo play has no race',()=>{
  const {g,a,b}=two(141005);const race=Crew.view(g,a).race;assert.ok(race);const m=g.crew.race.metric;
  bump(g,b,m,Math.floor(race.target/2));const ca=Directives.ensure(a).caches;bump(g,a,m,race.target);
  const ev=Crew.check(g,H());assert.ok(ev.some(e=>e.kind==='raceWin'&&e.pid===a.id));assert.ok(ev.some(e=>e.kind==='raceConsolation'&&e.pid===b.id));
  assert.equal(Directives.ensure(a).caches,ca+2);assert.equal(g.crew.race.winner,a.id);
  g.turn+=1;Crew.tick(g,H());assert.equal(g.crew.race.done,true);g.turn+=3;Crew.tick(g,H());assert.equal(g.crew.race.done,false,'a new race starts after the gap');
  const solo=E.createGame(141006,[{name:'Solo',class:'Scout'}]);solo.players.forEach(p=>city(solo,p));assert.equal(Crew.view(solo,solo.players[0]).race,null);
});

test('12.14 training pays each step once, in any order, and graduates with caches',()=>{
  const g=E.createGame(141007,[{name:'T',class:'Scout'}]),p=g.players[0];assert.equal(Training.view(g,p).done,0);
  const cr0=p.civ.resources.credits;p.researching='ion';let ev=Training.check(g,p,H());assert.ok(ev.some(e=>e.id==='research'));assert.equal(Training.view(g,p).done,1);
  assert.equal(Training.check(g,p,H()).length,0,'no double payout');
  city(g,p);p.builds=1;bump(g,p,'explored',15);g.turn+=3;ev=Training.check(g,p,H());
  assert.ok(ev.some(e=>e.kind==='trainingComplete'));assert.equal(Training.view(g,p).active,false);assert.equal(Directives.ensure(p).caches,2);assert.ok(p.civ.resources.credits>cr0);
  assert.equal(Training.check(g,p,H()).length,0);
});

test('12.14 eras advance every 20 cycles with cache and event rewards',()=>{
  const {g,a,b}=two(141008);Pacing.tick(g,H());const c0=Directives.ensure(a).caches;g.turn=20;Pacing.tick(g,H());
  assert.equal(Pacing.view(g,a,{score:E.civilizationScore}).era.name,'EXPANSION');assert.ok(Directives.ensure(a).caches>=c0+2,'era cache + windfall');assert.ok(g.pacing.events.length>=1);
  const before=Directives.ensure(b).caches;Pacing.tick(g,H());assert.equal(Directives.ensure(b).caches,before,'one-time per era');
  g.turn=200;Pacing.tick(g,H());assert.equal(Pacing.view(g,a,{score:E.civilizationScore}).era.name,'ASCENDANCY');assert.equal(Pacing.view(g,a,{score:E.civilizationScore}).era.nextIn,null);
});

test('12.14 catch-up raises directive rewards for a trailing captain only',()=>{
  const {g,a,b}=two(141009);const X={score:(gg,pid)=>pid===a.id?1000:200};Pacing.updateCatchup(g,X);
  assert.equal(a.catchup,0);assert.equal(b.catchup,0.5);
  Directives.refill(g,b);Directives.refill(g,a);const mk=p=>{const d=p.dir.slots[0];d.reward={credits:100};d.xp=0;d.caches=0;const m=d.metric;bump(g,p,m,d.target);const c=p.civ.resources.credits;Directives.check(g,p,H());return p.civ.resources.credits-c;};
  const paidA=mk(a),paidB=mk(b);assert.ok(paidB>paidA,`trailing captain earns more (${paidB} vs ${paidA})`);
  X.score=()=>1000;Pacing.updateCatchup(g,X);assert.equal(b.catchup,0);const lone=E.createGame(141010,[{name:'L',class:'Scout'}]);Pacing.updateCatchup(lone,X);assert.equal(lone.players[0].catchup,0);
});

test('12.14 victory path reports progress toward each enabled victory and sorts by closeness',()=>{
  const {g,a}=two(141011);a.civ.resources.credits=5000;a.civ.resources.alloys=1200;a.civ.resources.crystals=700;
  const v=Pacing.victoryPath(g,a,{score:()=>1500,techCount:40});assert.equal(v.find(x=>x.id==='economic').pct,100);assert.equal(v[0].id,'economic');
  g.factions.choir.inactive=false;g.fleets=g.fleets.filter(f=>f.owner==='terran');const m=Pacing.victoryPath(g,a,{score:()=>0,techCount:40}).find(x=>x.id==='military');assert.ok(m.pct>=0&&m.pct<=100);
  g.galaxy=g.galaxy||{};g.galaxy.sandbox=true;assert.deepEqual(Pacing.victoryPath(g,a,{score:()=>0}),[]);
});

test('12.14 kills build faction grudges; a grudge redirects the faction AI to the offender',()=>{
  const {g,a,b}=two(141012);const F=g.factions.syndicate;F.met=true;
  const mkE=()=>({id:'e'+Math.random(),owner:'syndicate',hp:10,maxHp:10,name:'Raider',q:1,r:1,atk:1});
  for(let i=0;i<3;i++){const e=mkE();g.fleets.push(e);E.killEnemy(g,e,a);}
  assert.ok(F.grudge[a.id]>=3);assert.equal(F.grudge[b.id]||0,0);
  const fleet={q:0,r:0};const ca=g.colonies.find(c=>c.ownerPid===a.id),cb=g.colonies.find(c=>c.ownerPid===b.id);
  const all=[{kind:'colony',e:ca,q:ca.q,r:ca.r},{kind:'colony',e:cb,q:cb.q,r:cb.r}];
  assert.equal(Personality.bias(g,'syndicate',F,all,fleet).e.ownerPid,a.id,'retaliates against the grudge holder');
  F.truce[a.id]=g.turn+5;F.truce[b.id]=g.turn+5;assert.equal(Personality.bias(g,'syndicate',F,all,fleet),false,'everyone paid up: hold fire');
});

test('12.14 personalities pick distinct targets: opportunists hit the weakest city, zealots covet wonders',()=>{
  const {g,a,b}=two(141013);const ca=g.colonies.find(c=>c.ownerPid===a.id),cb=g.colonies.find(c=>c.ownerPid===b.id);ca.hp=70;ca.maxHp=80;cb.hp=20;cb.maxHp=80;cb.wonders=[];ca.wonders=['forge'];
  const all=[{kind:'colony',e:ca,q:ca.q,r:ca.r},{kind:'colony',e:cb,q:cb.q,r:cb.r}];const f={q:0,r:0};
  assert.equal(Personality.bias(g,'syndicate',g.factions.syndicate,all,f).e.id,cb.id);assert.equal(Personality.bias(g,'choir',g.factions.choir,all,f).e.id,ca.id);assert.equal(Personality.bias(g,'helix',g.factions.helix,all,f),null);
});

test('12.14 offers: syndicate tribute buys a truce, helix trade sells research, declining and expiry work',()=>{
  const {g,a}=two(141014);g.factions.syndicate.met=true;g.factions.helix.met=true;a.civ.resources.credits=2000;a.civ.resources.crystals=500;
  g.turn=5;Personality.tick(g,H());const v=Personality.view(g,a);const trib=v.offers.find(o=>o.type==='tribute'),trade=v.offers.find(o=>o.type==='trade');assert.ok(trib&&trade);
  const cr=a.civ.resources.credits;const r=E.act(g,a,'respondOffer',{id:trib.id,accept:true});assert.equal(r.accepted,true);assert.equal(a.civ.resources.credits,cr-trib.cost.credits);assert.ok(g.factions.syndicate.truce[a.id]>g.turn);
  const rp=a.research||0;E.act(g,a,'respondOffer',{id:trade.id,accept:true});assert.ok(a.research>rp);
  assert.throws(()=>E.act(g,a,'respondOffer',{id:trib.id,accept:true}),/no longer available/);
  g.turn=10;g.factions.syndicate.truce={};Personality.tick(g,H());const o2=Personality.view(g,a).offers.find(o=>o.type==='tribute');assert.ok(o2);
  assert.equal(E.act(g,a,'respondOffer',{id:o2.id,accept:false}).accepted,false);
  g.turn=15;Personality.tick(g,H());const o3=Personality.view(g,a).offers.find(o=>o.type==='tribute');a.civ.resources.credits=0;assert.throws(()=>E.act(g,a,'respondOffer',{id:o3.id,accept:true}),/You need/);
  g.turn=30;Personality.tick(g,H());assert.equal(Personality.openOffers(g,a.id).filter(o=>o.turn<30).length,0);
  assert.equal(Personality.view(g,a).offers.every(o=>o.fid!=='choir'),true);
});

test('12.14 the choir (lore-locked) never makes offers',()=>{
  const {g,a}=two(141015);g.factions.choir.met=true;a.civ.resources.credits=9999;a.civ.resources.crystals=9999;g.turn=5;Personality.tick(g,H());assert.ok(Personality.openOffers(g,a.id).every(o=>o.fid!=='choir'));
});

test('12.14 save and reload keeps directives, crew, pacing, offers and grudges working',()=>{
  const {g,a,b}=two(141016);g.factions.syndicate.met=true;a.civ.resources.credits=3000;Directives.refill(g,a);a.dir.caches=3;a.dir.streak=4;Crew.view(g,a);g.turn=5;
  g.factions.syndicate.grudge={[a.id]:4};Personality.tick(g,H());
  const saved=JSON.parse(JSON.stringify(g,(k,v)=>(k[0]==='_'||k==='surge'?undefined:v)));
  assert.equal(saved.v,2);const loaded=E.upgrade(saved);loaded.resolving=false;E.computeTerritory(loaded);E.computeVisible(loaded);Object.assign(saved,loaded);
  const a2=saved.players.find(p=>p.id===a.id);assert.equal(a2.dir.caches,3);assert.equal(a2.dir.streak,4);assert.ok(saved.crew.goal);assert.ok(saved.offers.length>=1);assert.ok(saved.factions.syndicate.grudge[a.id]>=3.5);
  assert.doesNotThrow(()=>{E.publicState(saved);Directives.tick(saved,H());Crew.tick(saved,H());Pacing.tick(saved,H());Personality.tick(saved,H());Training.check(saved,a2,H());});
  assert.ok(Directives.view(saved,a2).list.length===3);
});

test('12.14 long autoplay with every system active stays fault-free and serializable',()=>{
  const {g}=two(141017);g.factions.syndicate.met=g.factions.helix.met=true;const err=console.error;let msgs=[];console.error=(...x)=>msgs.push(x.join(' '));
  try{for(let i=0;i<45;i++){g.players.forEach(p=>{p.ready=true;p.civ.resources.credits+=200;p.civ.resources.crystals+=60;});Turn.resolveTurn(g,null,{enemies:true,world:true,narr:false});}}finally{console.error=err;}
  assert.deepEqual((g.faults||[]).map(f=>f.phase),[],msgs.join('\n'));assert.doesNotThrow(()=>JSON.stringify(E.publicState(g)));
  assert.ok(Pacing.view(g,g.players[0],{score:E.civilizationScore}).era.index>=2);
});

test('12.14 telemetry summarises directives, caches, crew and cycle cost and stays bounded',()=>{
  const Telemetry=require('../telemetry');const {g,a}=two(141018);Directives.refill(g,a);a.dir.caches=5;for(let i=0;i<5;i++)Directives.open(g,a,H());
  for(let i=0;i<150;i++){Telemetry.record(g,{ms:10+i,idle:Telemetry.snapshotIdle(g)});}
  const s=Telemetry.summary(g);assert.equal(s.version,require('../package.json').version);assert.equal(g.telemetry.cycles.length,120);assert.ok(s.cycle.avgMs>0&&s.cycle.maxMs===159);
  const pa=s.players.find(p=>p.id===a.id);assert.equal(pa.caches.opened,5);assert.equal(pa.caches.common+pa.caches.rare+pa.caches.epic+pa.caches.legendary+pa.caches.unique,5);assert.equal(pa.directives.issued,3);
  assert.doesNotThrow(()=>JSON.stringify(s));assert.ok(fsExists('public/telemetry.html'));
});
function fsExists(p){return require('node:fs').existsSync(require('node:path').join(__dirname,'..',p));}

test('12.14 standing bot playtest: two bots play a campaign through the real entry points with every invariant holding',()=>{
  const {spawnSync}=require('node:child_process');const path=require('node:path');
  const r=spawnSync(process.execPath,[path.join(__dirname,'..','scripts','playtest.js'),'1','14','2','--quiet'],{encoding:'utf8',timeout:120000,env:{...process.env,PLAYTEST_CYCLE_MS:'8000'}});
  assert.equal(r.status,0,'playtest failed:\n'+r.stdout+r.stderr);assert.match(r.stdout,/PLAYTEST PASSED/);
});
test('12.14 fuzz script runs from the repository root and reports no unexpected exceptions',()=>{
  const {spawnSync}=require('node:child_process');const path=require('node:path');
  const r=spawnSync(process.execPath,[path.join(__dirname,'..','scripts','fuzz.js'),'.','2','12'],{encoding:'utf8',timeout:150000,cwd:path.join(__dirname,'..')});
  assert.match(r.stdout,/NO NON-GAME EXCEPTIONS/,r.stdout+r.stderr);
});

test('12.14 the release script never packages runtime save data (data/ holds live campaign saves, not source)',()=>{
  const fs=require('node:fs'),path=require('node:path');const sh=fs.readFileSync(path.join(__dirname,'..','scripts','release.sh'),'utf8');
  assert.match(sh,/--exclude=\.\/data/);assert.match(sh,/--exclude=node_modules/);
});
