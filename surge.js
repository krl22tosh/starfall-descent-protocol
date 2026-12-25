'use strict';
/* STARFALL cooperative tactical mini-games (12.28.0: actual canvas games,
   not button sequences — needle timing, lane dodge, signal tuning in
   public/minigames.js). Server contract unchanged: progress/per/errors,
   need = sequence.length*2, 18s window, team rewards. */
const E = require('./engine');
const LEGACY = ['mash', 'hold', 'sync', 'relay', 'salvage'];
const CHALLENGES = {
  reactor: { mechanic:'needle', howto:'Tap when the needle is inside the glowing zone.', title: 'REACTOR MELTDOWN', prompt: 'Stabilize the core: tap when the temperature needle sweeps through the stable band.', choices: [{id:'coolant',label:'❄ COOLANT',hint:'Lower reactor temperature'},{id:'reroute',label:'⚡ REROUTE',hint:'Balance power between systems'},{id:'vent',label:'◉ VENT',hint:'Release dangerous pressure'}], sequence:['coolant','reroute','vent','coolant','vent'] },
  navigation: { mechanic:'lanes', howto:'Steer between lanes and dodge every hazard.', title: 'ASTEROID NAVIGATION', prompt: 'Pilot through the debris field: change lanes to dodge every asteroid.', choices: [{id:'port',label:'↖ PORT',hint:'Move to the left corridor'},{id:'center',label:'↑ CENTER',hint:'Hold the central route'},{id:'starboard',label:'↗ STARBOARD',hint:'Move to the right corridor'}], sequence:['port','center','starboard','center','port'] },
  decryption: { mechanic:'tune', howto:'Drag to match the drifting signal and hold the lock.', title: 'PRECURSOR DECRYPTION', prompt: 'Decode the ancient signal: drag the dial to match its wave and hold the lock.', choices: [{id:'scan',label:'⌕ SCAN',hint:'Collect raw signal data'},{id:'filter',label:'◈ FILTER',hint:'Remove interference'},{id:'translate',label:'⌘ TRANSLATE',hint:'Resolve the alien language'}], sequence:['scan','filter','translate','filter','translate'] },
  weapons: { mechanic:'needle', howto:'Tap when the needle is inside the glowing zone.', title: 'WEAPONS CALIBRATION', prompt: 'Align the Rift Lance: tap when the charge needle crosses the fire window.', choices: [{id:'charge',label:'⚡ CHARGE',hint:'Feed the weapon capacitors'},{id:'align',label:'⊕ ALIGN',hint:'Calibrate the firing solution'},{id:'fire',label:'✦ FIRE',hint:'Release the focused beam'}], sequence:['charge','align','charge','align','fire'] },
  repair: { mechanic:'tune', howto:'Drag to match the drifting signal and hold the lock.', title: 'EMERGENCY REPAIR', prompt: 'Restore ship systems: drag the dial to match the power frequency and hold the lock.', choices: [{id:'power',label:'⚡ POWER',hint:'Restore auxiliary power'},{id:'coolant',label:'❄ COOLANT',hint:'Stabilize reactor temperature'},{id:'shields',label:'⬡ SHIELDS',hint:'Bring defensive screens online'}], sequence:['power','coolant','shields','coolant','shields'] },
  boarding: { mechanic:'lanes', howto:'Steer between lanes and dodge every hazard.', title: 'BOARDING ACTION', prompt: 'Coordinate the away team: slip between lanes past the security sweep.', choices: [{id:'cover',label:'▣ COVER',hint:'Protect the boarding team'},{id:'hack',label:'⌘ HACK',hint:'Disable security systems'},{id:'breach',label:'⚔ BREACH',hint:'Enter the secured compartment'}], sequence:['cover','hack','breach','cover','breach'] }
};
const STRATEGY = {title:'LEVIATHAN CRISIS',prompt:'Choose one strategic response. Orders resolve together when every captain has committed.',choices:[{id:'engage',label:'⚔ ENGAGE',hint:'Commit combat fleets to a coordinated strike'},{id:'contain',label:'⬡ CONTAIN',hint:'Advance coalition containment operations'},{id:'study',label:'⌕ STUDY',hint:'Analyze behavior and expose a vulnerability'},{id:'lure',label:'✦ LURE',hint:'Draw the creature away from inhabited systems'},{id:'evacuate',label:'⇧ EVACUATE',hint:'Protect exposed colonies and civilian fleets'}]};
const MODES = {
  lance: ['weapons','decryption','boarding','navigation'],
  bulwark: ['reactor','repair','navigation','decryption']
};
const live = s => s && s.status !== 'done';
function start(g, kind, opts = {}) {
  if (live(g.surge)) return null;
  const n=Math.max(1,g.players.length),now=Date.now(),lead=4000;
  const fallback=E.pick(MODES[kind]||MODES.bulwark),requested=CHALLENGES[opts.variant]?opts.variant:(LEGACY.includes(opts.variant)?opts.variant:null),variant=requested||(kind==='lance'?'strategy':fallback);
  const s={id:'sg'+now,kind,variant,title:variant==='strategy'?STRATEGY.title:(CHALLENGES[variant]?.title||(kind==='lance'?'RIFT LANCE':'EMERGENCY SHIELDS')),desc:variant==='strategy'?STRATEGY.prompt:(CHALLENGES[variant]?.prompt||`${kind==='lance'?'Coordinate the Rift Lance':'Coordinate emergency shields'} using the tactical exercise.`),startAt:now+lead,status:'countdown',progress:0,per:{},beats:[],holders:new Set(),holdNeed:Math.max(1,Math.ceil(n*.75)),tw:{},used:{},errors:0};
  if(variant==='strategy'){s.sequence=[];s.strategy={votes:{}};s.need=n;s.endAt=null;s.challenge={prompt:STRATEGY.prompt,choices:STRATEGY.choices,step:0,length:n,next:null,errors:0,last:null};}else if(CHALLENGES[variant]){s.sequence=CHALLENGES[variant].sequence.slice();s.step=0;s.challenge={prompt:CHALLENGES[variant].prompt,mechanic:CHALLENGES[variant].mechanic,howto:CHALLENGES[variant].howto,choices:CHALLENGES[variant].choices,step:0,length:s.sequence.length,next:s.sequence[0],errors:0,last:null};s.need=s.sequence.length*2;s.endAt=s.startAt+18000;}
  else if(variant==='mash'){s.need=n*30;s.endAt=s.startAt+9000;}
  else if(variant==='hold'){s.need=60;s.endAt=s.startAt+10000;}
  else if(variant==='sync'){for(let i=0;i<6;i++)s.beats.push(s.startAt+1500+i*1100);s.need=6*n;s.endAt=s.beats[5]+900;}
  else if(variant==='relay'){s.need=n;s.endAt=s.startAt+10000;}
  else{s.need=n*5;s.endAt=s.startAt+9000;}
  g.players.forEach(p=>{s.per[p.id]=0;});g.surge=s;g.lastSurge=g.turn;
  E.fx(g,'surge',{kind,variant});E.log(g,`${s.title}! ${s.desc}`,'sys');
  E.beat(g,'surge',kind==='lance'?'The crew must calibrate and fire the Rift Lance together.':'The crew must stabilize the ship and restore its defensive systems.',6);
  return s;
}
function choose(g,pid,choice){
  const s=g.surge,now=Date.now();if(!s||s.status==='done'||now<s.startAt-200||!(pid in s.per))return;
  if(s.variant==='strategy'){if(s.status!=='live'||s.strategy.votes[pid]||!STRATEGY.choices.some(x=>x.id===choice))return;s.strategy.votes[pid]=choice;s.per[pid]=1;s.progress=Object.keys(s.strategy.votes).length;s.challenge.step=s.progress;s.challenge.last={pid,choice,ok:true};if(s.progress>=s.need)finish(g);return;}
  if(now>s.endAt+200||!CHALLENGES[s.variant])return;
  const expected=s.sequence[s.step],ok=choice===expected;
  if(ok){s.progress=Math.min(s.need,s.progress+1);s.per[pid]++;s.step=(s.step+1)%s.sequence.length;s.challenge.step=s.step;s.challenge.next=s.sequence[s.step];s.challenge.last={pid,choice,ok:true};}
  else{s.errors++;s.challenge.errors=s.errors;s.step=0;s.challenge.step=0;s.challenge.next=s.sequence[0];s.challenge.last={pid,choice,ok:false,expected};}
  if(s.progress>=s.need)s.challenge.complete=true;
}
function tap(g,pid){
  const s=g.surge,now=Date.now();if(!s||s.status==='done'||now<s.startAt-300||now>s.endAt+250||!(pid in s.per))return;
  if(CHALLENGES[s.variant])return;
  if(s.variant==='mash'){const w=s.tw[pid]=s.tw[pid]&&now-s.tw[pid].t<1000?s.tw[pid]:{t:now,c:0};if(++w.c>14)return;s.per[pid]++;s.progress=Math.min(s.need,s.progress+1);}
  else if(s.variant==='sync'){const used=s.used[pid]=s.used[pid]||new Set();let best=-1,bd=400;s.beats.forEach((b,i)=>{const d=Math.abs(now-b);if(!used.has(i)&&d<bd){bd=d;best=i;}});if(best>=0){used.add(best);s.per[pid]++;s.progress=Math.min(s.need,s.progress+1);}}
  else if(s.variant==='relay'){if(!s.per[pid]){s.per[pid]=1;s.progress=Math.min(s.need,s.progress+1);}}
  else if(s.variant==='salvage'){if(s.per[pid]<5){s.per[pid]++;s.progress=Math.min(s.need,s.progress+1);}}
}
function hold(g,pid,on){const s=g.surge;if(!s||s.status==='done'||s.variant!=='hold'||!(pid in s.per))return;if(on)s.holders.add(pid);else s.holders.delete(pid);}
function tick(g){const s=g.surge;if(!s||s.status==='done')return null;const now=Date.now();if(s.status==='countdown'&&now>=s.startAt)s.status='live';if(s.status==='live'&&s.variant==='hold'&&s.holders.size>=s.holdNeed){s.progress=Math.min(s.need,s.progress+1);s.holders.forEach(pid=>{s.per[pid]+=1;});}if(s.status==='live'&&s.progress>=s.need){finish(g);return'done';}if(s.endAt&&now>=s.endAt){finish(g);return'done';}return'tick';}
function finish(g){
  const s=g.surge;s.status='done';s.holders.clear();const ratio=s.progress/s.need,tier=ratio>=1?'perfect':ratio>=.6?'success':ratio>=.3?'partial':'fail',top=g.players.slice().sort((a,b)=>(s.per[b.id]||0)-(s.per[a.id]||0))[0],xp={fail:5,partial:20,success:40,perfect:70}[tier];let text;
  if(s.kind==='lance'&&s.variant==='strategy'){const votes=Object.values(s.strategy?.votes||{}),count=id=>votes.filter(v=>v===id).length,lev=g.fleets.find(f=>f.owner==='leviathan'&&f.hp>0),engage=count('engage'),contain=count('contain'),study=count('study'),lure=count('lure'),evacuate=count('evacuate'),dmg=engage*24+study*8+lure*12;if(lev&&dmg){E.applyDamage(lev,dmg,1);E.fx(g,'surgehit',{q:lev.q,r:lev.r,dmg});if(lev.hp<=0)E.killEnemy(g,lev,top);}const activeThreat=g.galaxy?.threatSystem?.selected?.find(t=>t.stage!=='dormant'&&t.stage!=='defeated');if(activeThreat&&contain)activeThreat.progress=Math.min(activeThreat.required,(activeThreat.progress||0)+contain*22);if(evacuate)g.colonies.filter(c=>c.ownerPid).forEach(c=>{c.hp=Math.min(c.maxHp||100,(c.hp||0)+evacuate*8);});text=`Strategic response: ${engage} engage, ${contain} contain, ${study} study, ${lure} lure, ${evacuate} evacuate. ${dmg} coordinated damage.`;}else if(s.kind==='lance'){const lev=g.fleets.find(f=>f.owner==='leviathan'&&f.hp>0),dmg={fail:0,partial:25,success:60,perfect:110}[tier];if(lev&&dmg){E.applyDamage(lev,dmg,1);E.fx(g,'surgehit',{q:lev.q,r:lev.r,dmg});text=`The coordinated lance strikes the Leviathan for ${dmg}!`;if(lev.hp<=0)E.killEnemy(g,lev,top);}else text=lev?'The lance loses coherence before impact.':'The charge dissipates harmlessly.';}
  else{const heal={fail:0,partial:8,success:16,perfect:28}[tier];g.fleets.filter(f=>f.owner==='terran'&&f.hp>0).forEach(f=>{f.hp=Math.min(f.maxHp,f.hp+heal);if(tier==='success'||tier==='perfect')f.shield=f.maxShield;});g.colonies.forEach(c=>{c.hp=Math.min(c.maxHp,c.hp+heal*1.5);});text=heal?`Emergency teams restore ${heal} hull to ships and ${Math.round(heal*1.5)} hull to colonies.`:'The repair sequence fails; the damage continues.';}
  g.players.forEach(p=>E.gainXp(g,p,xp));s.result={tier,ratio:Math.round(ratio*100),text,mvp:top&&s.per[top.id]?top.name:null,errors:s.errors||0,challenge:s.title};E.log(g,`${s.title}: ${tier.toUpperCase()} (${s.result.ratio}%). ${text}`,'sys');E.fx(g,'surgeEnd',{tier,kind:s.kind,text});E.fx(g,'banner',{text:tier==='fail'?'SURGE FAILED':tier==='perfect'?'PERFECT SURGE':'SURGE SUCCESS',sub:text,color:tier==='fail'?'#ff647f':'#6cf0bc'});E.beat(g,'surge',tier==='fail'?'The crew cannot coordinate the systems in time.':`The crew moves as one. ${text}`,6);E.checkMissions(g);
}
function publicState(s){if(!s)return null;return{id:s.id,kind:s.kind,variant:s.variant,title:s.title,desc:s.desc,startAt:s.startAt,endAt:s.endAt,need:s.need,progress:Math.min(s.need,Math.round(s.progress)),per:s.per,beats:s.beats,holders:s.holders?s.holders.size:0,holdNeed:s.holdNeed,challenge:s.challenge?{prompt:s.challenge.prompt,mechanic:s.challenge.mechanic||null,howto:s.challenge.howto||null,choices:s.challenge.choices,step:s.challenge.step,length:s.challenge.length,next:s.challenge.next,errors:s.challenge.errors,last:s.challenge.last,complete:s.challenge.complete}:null,status:s.status,result:s.result||null};}
module.exports={start,choose,tap,hold,tick,finish,isLive:s=>s&&s.status==='live',live,VARIANTS:Object.keys(CHALLENGES),CHALLENGES,publicState};
