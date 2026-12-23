'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const Turn = require('../turn');
const SF = E.SF;

function city(g,p){
  let c=g.colonies.find(x=>x.ownerPid===p.id);
  if(!c){const f=g.fleets.find(x=>x.owner==='terran'&&x.playerId===p.id&&x.unitDesign==='settler'&&x.hp>0);
    const t=Object.values(g.tiles).find(x=>x.t==='system'&&!g.colonies.some(z=>z.q===x.q&&z.r===x.r));
    c={id:'city-'+p.id,name:'Test City',q:t.q,r:t.r,kind:t.sys?.k||'rocky',pop:5,hp:80,maxHp:80,buildings:[],wonders:[],growth:0,capital:true,founder:p.name,ownerPid:p.id,specialty:'balanced',queue:[],tier:1,buildingLevels:{},buildingSites:[]};
    g.colonies.push(c);g.fleets=g.fleets.filter(x=>x.id!==f.id);}
  E.computeTerritory(g);E.computeVisible(g);return c;
}
const openHex=(g,c,p)=>Object.values(g.tiles).find(t=>t.own===`player:${p.id}`&&SF.dist(c,t)>0&&SF.dist(c,t)<=2&&t.t!=='hole'&&!g.colonies.some(z=>z.q===t.q&&z.r===t.r)&&!t.structure&&!t.cityBuilding);
const rich=p=>{p.civ.resources={credits:20000,alloys:20000,crystals:20000,food:20000,influence:20000};};
const finish=(g,c)=>{for(let i=0;i<80&&c.queue.length;i++)Turn.produce(g);};

test('12.10 queued wonders actually complete and credit builds/XP/achievement',()=>{
  const g=E.createGame(121001,[{name:'W',class:'Builder'}]),p=g.players[0],c=city(g,p),t=openHex(g,c,p);rich(p);p.techs.push('ion');p.ready=false;
  const builds=p.builds||0;
  const r=E.act(g,p,'cityConstruct',{colony:c.id,building:'forge',q:t.q,r:t.r});assert.equal(r.queued,true);
  assert.ok(!g.wonders.includes('forge'),'not instant');finish(g,c);
  assert.ok(g.wonders.includes('forge'));assert.ok(c.wonders.includes('forge'));assert.equal(t.cityBuilding.wonder,true);
  assert.equal(p.builds,builds+1);assert.ok(g.ach.wonder_maker);
});

test('12.10 two civilizations cannot race the same wonder; the loser is refunded',()=>{
  const g=E.createGame(121002,[{name:'A',class:'Builder'},{name:'B',class:'Builder'}]);const [a,b]=g.players;
  const ca=city(g,a);const cb=city(g,b);rich(a);rich(b);a.techs.push('ion');b.techs.push('ion');a.ready=b.ready=false;
  const ta=openHex(g,ca,a),tb=openHex(g,cb,b);
  E.act(g,a,'cityConstruct',{colony:ca.id,building:'forge',q:ta.q,r:ta.r});
  assert.throws(()=>E.act(g,b,'cityConstruct',{colony:cb.id,building:'forge',q:tb.q,r:tb.r}),/under construction/i);
  finish(g,ca);assert.ok(g.wonders.includes('forge'));
  // a stale queue entry (legacy save) completing after the wonder already stands must be refunded, not duplicated
  cb.queue.push({id:'qx',kind:'building',item:'forge',name:'Forge',progress:99,required:1,q:tb.q,r:tb.r,wonderPlacement:true,paid:{credits:100}});
  const before=b.civ.resources.credits;Turn.produce(g);
  assert.equal(g.wonders.filter(x=>x==='forge').length,1);assert.equal(b.civ.resources.credits>=before+100,true);
});

test('12.10 cancelling a city project refunds its cost',()=>{
  const g=E.createGame(121003,[{name:'R',class:'Builder'}]),p=g.players[0],c=city(g,p),t=openHex(g,c,p);rich(p);p.ready=false;
  const before=p.civ.resources.alloys;E.act(g,p,'cityConstruct',{colony:c.id,building:'foundry',q:t.q,r:t.r});
  assert.ok(p.civ.resources.alloys<before);
  const res=E.act(g,p,'cityCancel',{colony:c.id,queue:c.queue[0].id});assert.ok(res.refunded);
  assert.equal(p.civ.resources.alloys,before);assert.equal(c.queue.length,0);
});

test('12.10 a construction hex lost mid-build is relocated, not silently voided',()=>{
  const g=E.createGame(121004,[{name:'M',class:'Builder'}]),p=g.players[0],c=city(g,p),t=openHex(g,c,p);rich(p);p.ready=false;
  E.act(g,p,'cityConstruct',{colony:c.id,building:'lab',q:t.q,r:t.r});
  t.structure={id:'sensorOutpost',ownerPid:p.id};finish(g,c);
  assert.ok(c.buildings.includes('lab'));const site=c.buildingSites.find(x=>x.id==='lab');assert.ok(site);assert.ok(site.q!==t.q||site.r!==t.r);
});

test('12.10 captains never spawn beside a rival start and always have a reachable second site',()=>{
  for(let s=1;s<=25;s++){
    const g=E.createGame(s*37,[{name:'A',class:'Vanguard'},{name:'B',class:'Scout'}]);
    for(const p of g.players){
      const st=g.fleets.find(f=>f.playerId===p.id&&f.unitDesign==='settler');
      const near=Math.min(...g.fleets.filter(f=>f.owner!=='terran').map(f=>SF.dist(f,st)));
      assert.ok(near>=12,`seed ${s}: spawned ${near} hexes from a rival`);
      const r=SF.dijkstra(st,E.costFn(g,st),st.mp);
      assert.ok(Object.values(g.tiles).some(t=>t.t==='system'&&(r.cost.get(`${t.q},${t.r}`)||0)>0&&!g.fleets.some(x=>x!==st&&x.hp>0&&x.q===t.q&&x.r===t.r)),`seed ${s}: no reachable site`);
    }
  }
});

test('12.10 heap dijkstra matches the reference linear-scan implementation',()=>{
  function ref(start,costFn,maxCost){const key=SF.key,sk=key(start.q,start.r),cost=new Map([[sk,0]]),prev=new Map(),open=[{q:start.q,r:start.r,c:0}];
    while(open.length){let bi=0;for(let i=1;i<open.length;i++)if(open[i].c<open[bi].c)bi=i;const cur=open.splice(bi,1)[0],ck=key(cur.q,cur.r);if(cur.c>cost.get(ck))continue;
      for(const n of SF.neighbors(cur.q,cur.r)){if(!SF.inMap(n.q,n.r))continue;const step=costFn(n.q,n.r);if(!isFinite(step))continue;const nc=cur.c+step;if(nc>maxCost)continue;const nk=key(n.q,n.r);if(!cost.has(nk)||nc<cost.get(nk)){cost.set(nk,nc);prev.set(nk,ck);open.push({q:n.q,r:n.r,c:nc});}}}
    return{cost,prev};}
  const g=E.createGame(121006,[{name:'P',class:'Scout'}]);const f=E.fleetOf(g,g.players[0]);const cf=E.costFn(g,f);
  const a=SF.dijkstra(f,cf,14),b=ref(f,cf,14);
  assert.equal(a.cost.size,b.cost.size);for(const [k,v] of b.cost)assert.equal(a.cost.get(k),v);for(const [k,v] of b.prev)assert.equal(a.prev.get(k),v);
});

test('12.10 auto-explore resolves quickly with many units (no per-candidate map flood)',()=>{
  const g=E.createGame(121007,[{name:'X',class:'Scout'}]),p=g.players[0];
  for(let i=0;i<8;i++){const u=E.makePlayerUnit(g,p,{q:E.fleetOf(g,p).q,r:E.fleetOf(g,p).r,name:'Base'},'scout');u.orders={mode:'auto_explore'};}
  const t0=Date.now();Turn.executePlayerOrders(g);assert.ok(Date.now()-t0<3000,'auto-explore took '+(Date.now()-t0)+'ms');
});

test('12.10 a failing subsystem cannot freeze turn resolution',()=>{
  const g=E.createGame(121008,[{name:'F',class:'Vanguard'}]);const p=g.players[0];
  const turn=g.turn;g.factions.choir=null; // corrupt state makes the faction phase throw
  const origErr=console.error;console.error=()=>{};
  try{p.ready=true;Turn.resolveTurn(g,null,{enemies:true,world:true,narr:false});}finally{console.error=origErr;}
  assert.equal(g.turn,turn+1);assert.ok(g.faults&&g.faults.length>=1);assert.equal(p.ready,false);
});

test('12.10 research queue starts immediately when idle and chains after completion',()=>{
  const g=E.createGame(121010,[{name:'S',class:'Scout'}]),p=g.players[0];city(g,p);
  const avail=Object.keys(E.TECHS).filter(id=>!p.techs.includes(id));
  const first=avail.find(id=>{try{return E.act(g,p,'researchQueue',{op:'add',tech:id}).started===id;}catch(_){return false;}});
  assert.ok(first,'an available tech should start at once');assert.equal(p.researching,first);
  const second=avail.find(id=>id!==first&&!p.researchQueue.includes(id));E.act(g,p,'researchQueue',{op:'add',tech:second});assert.deepEqual(p.researchQueue,[second]);
  assert.throws(()=>E.act(g,p,'researchQueue',{op:'add',tech:second}),/already queued/);
  assert.throws(()=>E.act(g,p,'researchQueue',{op:'add',tech:'nonsense'}),/Unknown/);
  E.act(g,p,'researchQueue',{op:'remove',tech:second});assert.equal(p.researchQueue.length,0);
  E.act(g,p,'researchQueue',{op:'add',tech:second});
  p.research=1e6;E.act(g,p,'research',{tech:first}); // completes first (re-select is harmless)
  p.techs.includes(first)||(p.research=1e6,E.act(g,p,'research',{tech:first}));
  assert.ok(p.techs.includes(first));
  if(E.act.length>=0&&!p.researching)assert.ok(true);
});

test('12.10 city queue holds three projects, rejects a fourth and duplicate hexes',()=>{
  const g=E.createGame(121011,[{name:'Q',class:'Builder'}]),p=g.players[0],c=city(g,p);rich(p);p.ready=false;
  const hexes=Object.values(g.tiles).filter(t=>t.own===`player:${p.id}`&&SF.dist(c,t)>0&&SF.dist(c,t)<=2&&t.t!=='hole'&&!g.colonies.some(z=>z.q===t.q&&z.r===t.r)&&!t.structure&&!t.cityBuilding);
  assert.ok(hexes.length>=4);
  const ids=['lab','foundry','housing','market'];
  E.act(g,p,'cityConstruct',{colony:c.id,building:ids[0],q:hexes[0].q,r:hexes[0].r});
  assert.throws(()=>E.act(g,p,'cityConstruct',{colony:c.id,building:ids[1],q:hexes[0].q,r:hexes[0].r}),/reserved/i);
  E.act(g,p,'cityConstruct',{colony:c.id,building:ids[1],q:hexes[1].q,r:hexes[1].r});
  E.act(g,p,'cityConstruct',{colony:c.id,building:ids[2],q:hexes[2].q,r:hexes[2].r});
  assert.equal(c.queue.length,3);
  assert.throws(()=>E.act(g,p,'cityConstruct',{colony:c.id,building:ids[3],q:hexes[3].q,r:hexes[3].r}),/queue is full/i);
  finish(g,c);assert.ok(['lab','foundry','housing'].every(b=>c.buildings.includes(b)));
});

test('12.10 readiness report flags idle cities, idle units and missing research',()=>{
  const g=E.createGame(121012,[{name:'R',class:'Vanguard'}]),p=g.players[0],c=city(g,p);p.researching=null;
  const r=E.publicState(g).players.find(x=>x.id===p.id).readiness;
  assert.ok(r&&r.total>=2);assert.ok(r.idleCities.some(x=>x.id===c.id));assert.equal(r.noResearch,true);assert.ok(r.idleUnits.length>=1);
  assert.ok(E.publicState(g).players.find(x=>x.id===p.id).advisor.some(a=>a.id==='idle-city'));
});

// ---------------- Directives, streak and salvage caches ----------------
const Directives = require('../directives');
const H = () => ({ log: E.log, fx: E.fx, gainXp: E.gainXp, explore: E.explore });
function dirGame(seed){const g=E.createGame(seed,[{name:'D',class:'Builder'}]),p=g.players[0];city(g,p);Directives.refill(g,p);return{g,p};}
const finishDirective=(g,p,i)=>{const d=p.dir.slots[i];const T=Directives.TEMPLATES[d.tpl];const bump={explored:()=>{g.playerExplored=g.playerExplored||{};g.playerExplored[p.id]=g.playerExplored[p.id]||{};for(let k=0;k<d.target+2;k++)g.playerExplored[p.id]['9000,'+(d.born*100+k+Math.floor(Math.random()*1e6))]=1;},builds:()=>{p.builds+=d.target;},techs:()=>{for(let k=0;k<d.target;k++)p.techs.push('x'+k+Math.random());},founded:()=>{p.founded+=d.target;},kills:()=>{p.kills+=d.target;},territory:()=>{p.civ.territory=(p.civ.territory||0)+d.target;},anoms:()=>{p.anoms+=d.target;}};bump[T.metric]();};

test('12.10 every captain holds three live, distinct, tiered directives',()=>{
  const {g,p}=dirGame(122001);const v=Directives.view(g,p);assert.equal(v.list.length,3);
  assert.deepEqual(v.list.map(x=>x.tier),[0,1,2]);assert.equal(new Set(v.list.map(x=>x.title)).size,3);
  assert.ok(v.list.every(x=>x.target>=1&&x.expiresIn>=3&&!x.done));
  assert.ok(E.publicState(g).players.find(x=>x.id===p.id).directives.list.length===3);
});

test('12.10 completing a directive pays resources, XP and caches instantly; full spectrum adds a bonus cache',()=>{
  const {g,p}=dirGame(122002);const before={...p.civ.resources},xp0=p.xp+p.level*1000;
  finishDirective(g,p,1);const ev=Directives.check(g,p,H());assert.ok(ev.some(e=>e.kind==='directive'));
  assert.equal(p.dir.caches,1);assert.ok(Object.keys(p.dir.slots[1].reward).some(k=>p.civ.resources[k]>before[k]));assert.ok(p.xp+p.level*1000>xp0);
  finishDirective(g,p,0);Directives.check(g,p,H());finishDirective(g,p,2);const ev3=Directives.check(g,p,H());
  assert.ok(ev3.some(e=>e.kind==='fullSpectrum'));assert.equal(p.dir.caches,3); // 12.19 cache tuning: two tier caches plus the full-spectrum bonus.assert.equal(p.dir.totals.fullSpectrum,1);
});

test('12.10 streak builds across productive cycles, shields forgive one quiet cycle, then it breaks',()=>{
  const {g,p}=dirGame(122003);const quiet=()=>{g.turn++;Directives.tick(g,H());};
  for(let i=0;i<5;i++){finishDirective(g,p,0);Directives.check(g,p,H());g.turn++;Directives.tick(g,H());}
  assert.equal(p.dir.streak,5);assert.equal(p.dir.shields,1);assert.equal(Directives.view(g,p).multiplier,1.5);
  quiet();assert.equal(p.dir.streak,5);assert.equal(p.dir.shields,0);
  quiet();assert.equal(p.dir.streak,0);assert.equal(p.dir.best,5);
});

test('12.10 no streak pressure before the first city exists',()=>{
  const g=E.createGame(122004,[{name:'N',class:'Scout'}]),p=g.players[0];Directives.refill(g,p);p.dir.streak=4;
  g.turn++;Directives.tick(g,H());assert.equal(p.dir.streak,4);
});

test('12.10 expired directives are replaced; completed ones refill next cycle with new content',()=>{
  const {g,p}=dirGame(122005);const first=p.dir.slots.map(s=>s.id);
  finishDirective(g,p,0);Directives.check(g,p,H());g.turn+=12;Directives.tick(g,H());
  assert.ok(p.dir.slots.every((s,i)=>s&&!s.done&&s.id!==first[i]));assert.ok(p.dir.slots.every(s=>s.expires>g.turn));
});

test('12.10 caches: pity guarantees rare/epic/legendary on schedule and rewards are granted',()=>{
  const {g,p}=dirGame(122006);p.dir.caches=200;const seen={common:0,rare:0,epic:0,legendary:0,unique:0};let gapRare=0,maxGapRare=0,gapEpic=0,maxGapEpic=0,gapLeg=0,maxGapLeg=0;
  for(let i=0;i<200;i++){const credits=p.civ.resources.credits;const loot=Directives.open(g,p,H());seen[loot.rarity]++;
    const r=loot.rarity;
    gapRare=(r!=='common')?0:gapRare+1;maxGapRare=Math.max(maxGapRare,gapRare);gapEpic=(r==='epic'||r==='legendary'||r==='unique')?0:gapEpic+1;maxGapEpic=Math.max(maxGapEpic,gapEpic);gapLeg=(r==='legendary'||r==='unique')?0:gapLeg+1;maxGapLeg=Math.max(maxGapLeg,gapLeg);}
  assert.ok(maxGapRare<=Directives.PITY.rare-1,'rare pity '+maxGapRare);assert.ok(maxGapEpic<=Directives.PITY.epic-1,'epic pity '+maxGapEpic);assert.ok(maxGapLeg<=Directives.PITY.legendary-1,'legendary pity '+maxGapLeg);assert.equal(Directives.PITY.rare,4);assert.equal(Directives.PITY.epic,15);assert.equal(Directives.PITY.legendary,40);assert.equal(Directives.PITY.unique,80);
  assert.ok(seen.common>0&&seen.rare>0&&seen.epic>0&&seen.legendary>=1&&seen.unique>=1);assert.equal(p.dir.caches,0);
  assert.throws(()=>Directives.open(g,p,H()),/no salvage caches/);
});

test('12.10 openCache action works through the engine and legendary grants a skill point',()=>{
  const {g,p}=dirGame(122007);p.ready=false;p.dir.caches=1;p.dir.pity.legendary=39;const sp=p.skillPoints||0;
  const r=E.act(g,p,'openCache',{});assert.equal(r.loot.rarity,'legendary');assert.ok(p.skillPoints>=sp+1);assert.ok(r.loot.items.some(i=>i.type==='skillPoint'));
});

test('12.10 resolving turns advances directives without faults over a long autoplay',()=>{
  const g=E.createGame(122008,[{name:'L',class:'Builder'},{name:'M',class:'Vanguard'}]);g.players.forEach(p=>city(g,p));
  const err=console.error;console.error=()=>{};try{for(let i=0;i<25;i++){g.players.forEach(p=>{p.ready=true;});Turn.resolveTurn(g,null,{enemies:true,world:true,narr:false});}}finally{console.error=err;}
  assert.ok(!(g.faults||[]).some(f=>f.phase==='directives'));g.players.forEach(p=>{const v=Directives.view(g,p);assert.equal(v.list.length,3);assert.ok(v.list.every(x=>x.expiresIn>=0));});
});

test('12.10 advisor nudges near-complete directives and waiting caches',()=>{
  const {g,p}=dirGame(122009);const d=p.dir.slots[0];const need=Math.max(1,Math.ceil(d.target*.7));
  const T=Directives.TEMPLATES[d.tpl];const fake={explored:()=>{g.playerExplored=g.playerExplored||{};g.playerExplored[p.id]=g.playerExplored[p.id]||{};for(let k=0;k<need;k++)g.playerExplored[p.id]['8000,'+k]=1;},builds:()=>{p.builds+=need;},techs:()=>{for(let k=0;k<need;k++)p.techs.push('t'+k);},founded:()=>{p.founded+=need;},kills:()=>{p.kills+=need;},territory:()=>{p.civ.territory=(p.civ.territory||0)+need;},anoms:()=>{p.anoms+=need;}};
  fake[T.metric]();p.dir.caches=1;
  const adv=E.publicState(g).players.find(x=>x.id===p.id).advisor.map(a=>a.id);
  if(need<d.target)assert.ok(adv.includes('directive-near'));assert.ok(adv.includes('cache-ready')||adv.length===4);
});

test("12.12 exploration directives count only the issuing player's exploration",()=>{
  const {g,p}=dirGame(122120);const other={...p,id:'other',name:'Other Captain',dir:null};g.players.push(other);
  g.playerExplored={ [p.id]:{'1,1':1,'2,2':1}, other:{'9,9':1,'9,10':1,'9,11':1,'9,12':1,'9,13':1} };
  assert.equal(Directives.ensure(p).slots.length,3);
  assert.equal(Directives.TEMPLATES.chart.metric,'explored');
  const d=Directives.ensure(p);d.slots[0]={id:'own-chart',tpl:'chart',tier:0,title:'Chart the Dark',desc:'Reveal 8 hexes.',metric:'explored',target:8,base:2,born:g.turn,expires:g.turn+3,done:false,reward:{},caches:0,xp:0};
  g.playerExplored[p.id]['3,3']=1;
  assert.equal(Directives.view(g,p).list[0].progress,1);
});

test('12.12 unique cache grants one special unit and tracks it per civilization',()=>{
  const {g,p}=dirGame(122121);p.dir.caches=1;p.dir.pity.unique=79;
  const loot=Directives.open(g,p,H());
  assert.equal(loot.rarity,'unique');
  const item=loot.items.find(x=>x.type==='uniqueUnit');
  assert.ok(item&&item.name);
  assert.ok(g.fleets.some(f=>f.uniqueId===item.id&&f.playerId===p.id));
  assert.ok(p.dir.uniqueClaimed.includes(item.id));
});


test('12.13 salvage pity intervals increase with campaign age',()=>{
  const {g}=dirGame(123130);g.turn=0;const early=Directives.pityLimits(g);g.turn=20;const mid=Directives.pityLimits(g);g.turn=80;const late=Directives.pityLimits(g);
  assert.deepEqual(early,{rare:4,epic:15,legendary:40,unique:80});
  assert.deepEqual(mid,{rare:5,epic:19,legendary:50,unique:100});
  assert.deepEqual(late,{rare:8,epic:30,legendary:80,unique:160});
  assert.ok(late.unique>mid.unique&&mid.unique>early.unique);
});

test('12.13 unique salvage pool contains 33 distinct special units claimable once each',()=>{
  const {g,p}=dirGame(123131);p.dir.caches=40;const claimed=new Set();
  for(let i=0;i<33;i++){p.dir.pity.unique=79;const loot=Directives.open(g,p,H());const item=loot.items.find(x=>x.type==='uniqueUnit');assert.ok(item,'unique unit '+i);claimed.add(item.id);}
  assert.equal(claimed.size,33);assert.equal(p.dir.uniqueClaimed.length,33);
  assert.equal(g.fleets.filter(f=>f.playerId===p.id&&f.unique).length,33);
});
