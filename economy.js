'use strict';
const RES=['credits','alloys','crystals','food','influence'];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function ensure(g){
 g.economy=g.economy||{lastTickAt:Date.now(),elapsed:0,market:{},ledger:[],tick:0};
 g.economy.ledger=Array.isArray(g.economy.ledger)?g.economy.ledger:[];
 g.economy.market=g.economy.market||{};
 for(const r of RES)g.economy.market[r]=g.economy.market[r]||{price:1,supply:100,demand:100,trend:0};
}
function addLedger(g,entry){g.economy.ledger.unshift({at:Date.now(),turn:g.turn,...entry});g.economy.ledger=g.economy.ledger.slice(0,60);}
function tick(g,seconds=5){
 ensure(g);if(g.paused||g.phase!=='play')return[];
 const dt=clamp(Number(seconds)||0,0,30)/60,events=[];
 for(const p of g.players||[]){
  const cities=(g.colonies||[]).filter(c=>c.ownerPid===p.id);if(!cities.length)continue;
  p.civ=p.civ||{};const r=p.civ.resources||(p.civ.resources={});
  const totals={credits:0,alloys:0,crystals:0,food:0,influence:0,research:0};
  const breakdown=cities.map(c=>{
   const pop=Math.max(1,c.pop||1),b=c.buildings||[],specialty=c.specialty||'balanced';
   const out={credits:.55+pop*.055+(specialty==='commerce'?.7:0)+(b.includes('market')?.35:0),
    alloys:.16+(specialty==='industrial'?.24:0)+(b.includes('foundry')?.28:0),
    crystals:.035+(specialty==='science'?.06:0),
    food:.22+pop*.045+(specialty==='agriculture'?.35:0)+(b.includes('farm')?.25:0),
    influence:.025+(specialty==='cultural'?.05:0),
    research:(b.includes('lab')?.25:0)+(b.includes('academy')?.35:0)+(b.includes('dataCenter')?.2:0)+(b.includes('precursor_archive')?.3:0)};
   for(const k of Object.keys(totals))totals[k]+=out[k]||0;
   return{id:c.id,name:c.name,pop,output:Object.fromEntries(Object.entries(out).map(([k,v])=>[k,Number(v.toFixed(3))]))};
  });
  // Food is the only continuously consumed basic resource; this keeps population growth tied to supply.
  const consumption={food:cities.reduce((n,c)=>n+Math.max(1,c.pop||1)*.12,0)};
  const net={};for(const k of RES)net[k]=(totals[k]||0)-(consumption[k]||0);
  for(const k of RES)r[k]=clamp((Number(r[k])||0)+net[k]*dt,0,999999);
  p.research=(p.research||0)+totals.research*dt;
  p.civ.realTimeIncome=Object.fromEntries(RES.map(k=>[k,Number((totals[k]||0).toFixed(3))]));
  p.civ.realTimeNet=Object.fromEntries(RES.map(k=>[k,Number((net[k]||0).toFixed(3))]));
  const alerts=[];
  for(const k of RES){const rate=net[k]||0,stock=Number(r[k])||0;if(rate<-.001)alerts.push({resource:k,severity:stock<Math.abs(rate)*10?'critical':'warning',message:`${k} stock is falling at ${Math.abs(rate).toFixed(2)} per minute.`});else if(rate>.05&&stock>5000)alerts.push({resource:k,severity:'info',message:`${k} stockpile is accumulating; consider construction or trade.`});}
  p.civ.economyFeedback={turn:g.turn,updatedAt:Date.now(),cities:breakdown,production:{...totals},consumption,net,alerts,logistics:{colonies:cities.length,connectedRoutes:(g.universe?.economy?.tradeRoutes||[]).filter(x=>x.pid===p.id&&x.active).length,activeConvoys:(g.starfall?.convoys||[]).filter(x=>x.ownerPid===p.id&&x.status==='enroute').length}};
 }
 // Bounded market pressure reacts to real production and demand, with a visible trend instead of opaque price changes.
 const global={};
 for(const k of RES){
  const produced=(g.players||[]).reduce((n,p)=>n+(p.civ?.realTimeIncome?.[k]||0),0);
  const demand=(g.players||[]).reduce((n,p)=>n+Math.max(0,(p.civ?.resources?.[k]||0)/1000),0)+Math.max(1,g.colonies.length)*.1;
  const m=g.economy.market[k];m.supply=Math.max(1,m.supply*.999+produced*dt);m.demand=Math.max(1,m.demand*.999+demand*dt);
  const old=m.price;m.price=clamp(m.price*(1+(m.demand-m.supply)/(m.supply+m.demand)*.004),.35,4);m.trend=Number((m.price-old).toFixed(4));
  global[k]={price:Number(m.price.toFixed(3)),supply:Number(m.supply.toFixed(2)),demand:Number(m.demand.toFixed(2)),trend:m.trend};
 }
 g.economy.elapsed+=Number(seconds)||0;g.economy.tick++;
 if(g.economy.tick%12===0){
  const alerts=(g.players||[]).flatMap(p=>(p.civ?.economyFeedback?.alerts||[]).map(a=>({playerId:p.id,...a})));
  addLedger(g,{kind:'production',text:'Colony production, food consumption, logistics and galactic market pressure reconciled.',market:global,alerts});
  events.push({text:'Economic report updated.',market:global,alerts});
 }
 return events;
}
function publicState(g,pid){
 ensure(g);const p=(g.players||[]).find(x=>x.id===pid);
 return{market:Object.fromEntries(Object.entries(g.economy.market).map(([k,v])=>[k,{...v}])),ledger:g.economy.ledger.slice(0,8),elapsed:g.economy.elapsed,realTimeIncome:p?.civ?.realTimeIncome||{},realTimeNet:p?.civ?.realTimeNet||{},feedback:p?.civ?.economyFeedback||null,simulation:'continuous'};
}
module.exports={ensure,tick,publicState,addLedger};
