'use strict';
// Headless STARFALL fuzz: plays full campaigns with semi-random valid + garbage actions.
const path=require('path');const root=process.argv[2]&&!/^\d+$/.test(process.argv[2])?path.resolve(process.argv[2]):path.join(__dirname,'..');const R=f=>require(path.join(root,f));
const E=R('engine'),T=R('turn'),Campaign=R('campaign'),Storylines=R('storylines'),Expansion=R('expansion'),LF=R('living_frontier'),LW=R('living_worlds'),Chron=R('chronicle'),Economy=R('economy'),Esp=R('espionage'),Universe=R('universe');
const seeds=+process.argv[3]||8,turns=+process.argv[4]||60;
let rs=1;function rnd(){rs=(rs*1664525+1013904223)>>>0;return rs/4294967296;}
const pick=a=>a[Math.floor(rnd()*a.length)];
const bugs=new Map();
function note(where,e){if(e instanceof Error&&e.constructor===Error)return;const k=where+' :: '+(e&&e.stack?e.stack.split('\n').slice(0,3).join(' | '):String(e));const r=bugs.get(k)||{n:0,where,seed:cur};r.n++;bugs.set(k,r);}
let cur=0;
function tryAct(g,p,type,a,where){try{return E.act(g,p,type,a||{});}catch(e){note(where||type,e);}}
const sk=E.SF;
function ownedUnits(g,p){return g.fleets.filter(f=>f.owner==='terran'&&f.playerId===p.id&&f.hp>0&&!f.embarkedOn);}
function neighbors(q,r){return sk.ring(q,r,1);}
function playerTurn(g,p){
  p.ready=false;
  const techs=Object.keys(E.TECHS).filter(id=>{try{return !p.techs.includes(id);}catch(_){return false;}});
  if(!p.researching&&techs.length)tryAct(g,p,'research',{tech:pick(techs)});
  const units=ownedUnits(g,p);
  for(const u of units){
    for(let k=0;k<3;k++){
      const act=rnd();
      if(u.unitDesign==='settler'){
        const here=g.tiles[`${u.q},${u.r}`];
        if(here&&here.t==='system'&&rnd()<.7)tryAct(g,p,'colonize',{unitId:u.id},'colonize');
        else{const sys=Object.values(g.tiles).filter(t=>t.t==='system'&&sk.dist(t,u)<=Math.max(1,u.mp)&&sk.dist(t,u)>0);const t=sys.length?pick(sys):pick(neighbors(u.q,u.r));if(t)tryAct(g,p,'move',{unitId:u.id,q:t.q,r:t.r},'move');}
      }else if(act<.5){const n=pick(neighbors(u.q,u.r));if(n)tryAct(g,p,'move',{unitId:u.id,q:n.q,r:n.r},'move');}
      else if(act<.7){const foes=g.fleets.filter(x=>x.hp>0&&x.owner!=='terran'&&sk.dist(x,u)<=(u.range||2));if(foes.length){p.activeFleetId=u.id;tryAct(g,p,'attack',{kind:'fleet',id:pick(foes).id},'attack');}}
      else if(act<.8){p.activeFleetId=u.id;tryAct(g,p,pick(['scan','survey','startExpedition','repair','cloakFleet']),{},'misc-unit');}
      else if(act<.9){tryAct(g,p,'unitOrder',{id:u.id,order:pick(['none','alert','patrol','auto_explore','fortify'])},'unitOrder');}
    }
  }
  for(const c of g.colonies.filter(x=>x.ownerPid===p.id)){
    p.civ.resources.credits+=rnd()<.3?400:0;p.civ.resources.alloys+=rnd()<.3?200:0;p.civ.resources.crystals+=rnd()<.3?80:0;
    const owned=Object.values(g.tiles).filter(t=>t.own===`player:${p.id}`&&sk.dist(c,t)>0&&sk.dist(c,t)<=3&&!t.cityBuilding&&!t.structure);
    const bs=Object.keys(E.BUILD).concat(rnd()<.2?Object.keys(E.WONDERS):[]);
    if(owned.length)tryAct(g,p,'cityConstruct',{colony:c.id,building:pick(bs),q:pick(owned).q,r:pick(owned).r},'cityConstruct');
    tryAct(g,p,'cityQueue',{colony:c.id,item:'unit:'+pick(Object.keys(E.UNIT_PRODUCTION))},'cityQueue');
    if(rnd()<.3)tryAct(g,p,'cityUpgrade',{colony:c.id},'cityUpgrade');
    if(rnd()<.3&&c.buildings.length)tryAct(g,p,'cityUpgradeBuilding',{colony:c.id,building:pick(c.buildings)},'cityUpgradeBuilding');
    if(rnd()<.1)tryAct(g,p,'citySpecialize',{colony:c.id,specialty:pick(Object.keys(E.CITY_SPECIALTIES))},'citySpecialize');
    if(rnd()<.15)tryAct(g,p,'recruitArmy',{colony:c.id,unit:pick(Object.keys(E.GROUND_UNITS))},'recruitArmy');
  }
  if(rnd()<.1)tryAct(g,p,'civPolicy',{policy:pick(Object.keys(E.CIV_POLICIES))},'civPolicy');
  if(rnd()<.05)tryAct(g,p,'civGovernment',{government:pick(Object.keys(E.CIV_GOVERNMENTS))},'civGovernment');
  if(rnd()<.1)tryAct(g,p,'civEdict',{edict:pick(Object.keys(E.CIV_EDICTS))},'civEdict');
  // garbage args robustness
  const types=['move','attack','colonize','cityConstruct','cityQueue','diplomacy','vote','tradeRoute','ability','buildShip','refit','shipUpgrade','craftRelic','equipRelic','contribute','threatContribute','investigate','playerDiplomacy','diplomaticAction','accuse','buildMine','buildLine','buildDefense','extract','respawn','abandonContract','acceptContract','commanderUpgrade','createHero','plantBeacon','sabotage'];
  for(let i=0;i<4;i++){const junk=[{},{q:'x',r:null},{id:{},colony:[]},{q:1e9,r:-1e9},{building:'__proto__',item:'constructor'},{a:1}];tryAct(g,p,pick(types),pick(junk),'garbage');}
  if(g.players.length>1&&rnd()<.2){try{Universe.action(g,p.id,{type:pick(['claim','trade','status','x']),target:pick(g.players).id});}catch(e){note('Universe.action',e);}}
}
function resolve(g){
  const stepNames=['resolveTurn','Campaign.tick','Campaign.advance','Campaign.observe','Storylines.tick','Expansion.tick','LF.tick','LW.tick','Chron.tick','computeVisible','Economy.tick','Esp.tick'];
  const steps=[()=>T.resolveTurn(g,null,{enemies:true,world:true,narr:false}),()=>Campaign.tick(g),()=>Campaign.advance(g),()=>Campaign.observe(g),()=>Storylines.tick(g),()=>Expansion.tick(g),()=>LF.tick(g),()=>LW.tick(g),()=>Chron.tick(g),()=>E.computeVisible(g),()=>Economy.tick(g,10),()=>Esp.tick(g,45)];
  steps.forEach((s,i)=>{const t0=Date.now();try{s();}catch(e){note('RESOLVE:'+stepNames[i],e);}const d=Date.now()-t0;if(process.env.PROG&&d>300)console.error('   slow step',stepNames[i],d,'ms');});
}
let stats={games:0,turns:0,colonies:0,wonders:0,ended:0};
for(let s=1;s<=seeds;s++){
  cur=s;rs=s*7919;
  const crew=['Alpha','Beta','Gamma','Delta'].slice(0,1+(s%4)).map((n,i)=>({name:n,class:['Vanguard','Scout','Builder','Engineer'][i%4]}));
  let g;try{g=E.createGame(s*1013,crew,{mode:s%3===0?'quick':'standard'});}catch(e){note('createGame',e);continue;}
  stats.games++;
  for(let t=0;t<turns&&g.phase==='play';t++){
    for(const p of g.players){try{playerTurn(g,p);}catch(e){note('playerTurn',e);}p.ready=true;}
    const _t0=Date.now();g.resolving=true;resolve(g);g.resolving=false;stats.turns++;if(process.env.PROG)console.error("seed",s,"turn",g.turn,"ms",Date.now()-_t0);
    try{E.publicState(g);}catch(e){note('publicState',e);}
    try{for(const p of g.players)Universe.publicState(g,p.id);}catch(e){note('Universe.publicState',e);}
    g.players.forEach(p=>{p.ready=false;});
    try{JSON.stringify(g);}catch(e){note('serialize',e);}
  }
  stats.colonies+=g.colonies.length;stats.wonders+=(g.wonders||[]).length;if(g.phase!=='play')stats.ended++;
}
console.log(JSON.stringify(stats));
const out=[...bugs.values()].sort((a,b)=>b.n-a.n);
for(const b of out)console.log(`[${b.n}x seed ${b.seed}] ${[...bugs.entries()].find(([k,v])=>v===b)[0]}`);
if(!out.length)console.log('NO NON-GAME EXCEPTIONS');
