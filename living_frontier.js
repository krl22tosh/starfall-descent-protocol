'use strict';
// Deterministic, low-cost simulation layer for the Living Frontier. It augments
// existing campaigns; it never replaces or regenerates their saved map.
const crypto = require('crypto');
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest();
const pick = (seed, list, salt='') => list[hash(`${seed}:${salt}`).readUInt32BE(0) % list.length];
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
const REGIONS = [
  ['Nebula Expanse','ion storms','volatile gases','young stars'],['Ancient Reach','precursor ruins','dead megastructures','archaeological vaults'],
  ['Graveyard Belt','derelict fleets','salvage fields','pirate enclaves'],['Verdant Deep','living worlds','bio-resources','migratory ecosystems'],
  ['The Shattered Veil','quantum fractures','unstable wormholes','temporal echoes'],['Stellar Nursery','protostars','rare isotopes','radiation fronts'],
  ['Darkwater Expanse','dark matter','gravitational wells','silent signals'],['Outer Marches','unclaimed systems','frontier settlements','independent traders']
];
const EVENTS = [
  ['Solar Storm','A coronal storm disrupts exposed infrastructure.','energy',-8],['Trade Boom','A new route drives demand and commercial activity.','credits',18],
  ['Rogue World','A wandering planet enters the charted region. Survey teams report unusual mineral signatures.','research',12],
  ['Migration Wave','A civilian migration seeks stable worlds and new homes.','food',-6],['Ancient Transmission','A repeating signal reveals a fragment of pre-collapse navigation data.','research',20],
  ['Market Shock','A shortage in a distant sector sends prices surging.','credits',-10],['Stellar Bloom','A nearby star-forming region enriches local resource fields.','alloys',10],
  ['Wormhole Instability','A known passage shifts its exit coordinates.','influence',-5]
];
const WORKS = [
  {id:'dyson_swarm',name:'Dyson Swarm',desc:'A distributed stellar-energy network.',cost:{alloys:900,crystals:300,credits:500},turns:18,effect:'Empire-wide energy abundance'},
  {id:'world_engine',name:'World Engine',desc:'A planetary-scale climate and tectonic regulator.',cost:{alloys:650,crystals:240,credits:420},turns:15,effect:'Transforms a selected world into a high-capacity ecumenopolis'},
  {id:'quantum_gateway',name:'Quantum Gateway',desc:'A stable bridge between distant regions.',cost:{alloys:500,crystals:420,credits:350},turns:12,effect:'Opens a permanent long-range connection'},
  {id:'stellar_forge',name:'Stellar Forge',desc:'A star-fed industrial megastructure.',cost:{alloys:1000,crystals:260,credits:600},turns:20,effect:'Greatly increases advanced manufacturing'},
  {id:'galactic_defense',name:'Galactic Defense Network',desc:'A distributed early-warning and defensive lattice.',cost:{alloys:800,crystals:360,credits:520},turns:16,effect:'Improves crisis response across the known galaxy'}
];
function ensure(g){
  const lf=g.livingFrontier||(g.livingFrontier={version:1,regions:{},firstContacts:{},events:[],history:[],news:[],works:[],milestones:{},corporations:[],mercenaryOffers:[],rivalries:{},ancient:{cycle:3,fragments:[],revealed:false},beyond:{unlocked:false,threshold:0},planetary:{},discoveries:{},lastDiscoveryScanTurn:-1,lastEventTurn:0});
  lf.version=1;lf.regions=lf.regions||{};lf.firstContacts=lf.firstContacts||{};lf.events=lf.events||[];lf.history=lf.history||[];lf.news=lf.news||[];lf.works=lf.works||[];lf.milestones=lf.milestones||{};lf.corporations=lf.corporations||[];lf.mercenaryOffers=lf.mercenaryOffers||[];lf.rivalries=lf.rivalries||{};lf.ancient=lf.ancient||{cycle:3,fragments:[],revealed:false};lf.beyond=lf.beyond||{unlocked:false,threshold:0};lf.planetary=lf.planetary||{};lf.discoveries=lf.discoveries||{};lf.lastDiscoveryScanTurn=Number.isInteger(lf.lastDiscoveryScanTurn)?lf.lastDiscoveryScanTurn:-1;
  if(!lf.corporations.length)lf.corporations=[['Helix Dynamics','industrial'],['Meridian Exchange','trade'],['Asterion Biologics','biological'],['Peregrine Systems','logistics'],['Obsidian Research','science']].map(([name,sector],i)=>({id:`corp-${i+1}`,name,sector,capital:180+ i*45,influence:20+i*5,stance:'independent',level:1,headquarters:null}));
  if(!lf.mercenaryOffers.length)lf.mercenaryOffers=[{id:'merc-sentinel',name:'Sentinel Security Wing',role:'escort',cost:260,upkeep:8,atk:13,hp:95,move:3},{id:'merc-vanguard',name:'Frontier Vanguard Company',role:'assault',cost:340,upkeep:12,atk:17,hp:115,move:3},{id:'merc-surveyor',name:'Far Horizon Surveyors',role:'exploration',cost:220,upkeep:5,atk:7,hp:72,move:4}];
  // Preserve deterministic region descriptors for already charted frontier sectors.
  for(const f of (g.fleets||[]).filter(x=>x.owner==='terran'&&x.hp>0&&/scout|explor|pathfinder|survey/i.test(`${x.type} ${x.name} ${x.unitDesign||''}`))){
    const edge=Math.min(f.q, f.r, 119-f.q, 71-f.r); if(edge>12)continue;
    const sx=Math.floor(f.q/12),sy=Math.floor(f.r/12),id=`${sx}:${sy}`;
    if(!lf.regions[id]){const r=pick(g.seed,REGIONS,id);lf.regions[id]={id,name:r[0],phenomena:r.slice(1),discoveredTurn:g.turn,discoveredBy:f.playerId||null,depth:Math.max(1,Math.floor((120-edge)/12)),systems:3+hash(`${g.seed}:${id}:systems`).readUInt8(0)%7,generated:true};lf.history.unshift({turn:g.turn,type:'frontier',text:`New frontier region charted: ${r[0]}.`});lf.history=lf.history.slice(0,100);}
  }
  for(const c of g.colonies||[]){const id=c.id;if(!lf.planetary[id])lf.planetary[id]={colonyId:id,climate:pick(g.seed,['temperate','arid','oceanic','frozen','volcanic','verdant','toxic'],id),biome:pick(g.seed,['forests','grasslands','crystalline plains','fungal seas','ice shelves','basalt fields'],id+':biome'),environment:100,stability:75,development:0};}
  return lf;
}
function addHistory(lf,turn,type,text){lf.history.unshift({turn,type,text});lf.history=lf.history.slice(0,100);lf.news.unshift({turn,category:type,headline:text});lf.news=lf.news.slice(0,60);}
function tick(g){
 const lf=ensure(g),turn=g.turn||0;
 // Convert newly charted player sectors into persistent, useful discoveries.
 // The record is keyed by player + coordinate so reloading or revisiting never pays twice.
 if(lf.lastDiscoveryScanTurn!==turn){
  lf.lastDiscoveryScanTurn=turn;
  for(const p of g.players||[]){
   const seen=g.playerExplored?.[p.id]||{};
   for(const [coord,flag] of Object.entries(seen)){
    if(!flag)continue;
    const tile=g.tiles?.[coord];if(!tile)continue;
    const id=p.id+':'+coord;if(lf.discoveries[id])continue;
    const special=tile.special&&tile.special.discovered;
    const system=tile.t==='system';
    const deposit=!!tile.res;
    if(!special&&!system&&!deposit)continue;
    const resources=p.civ?.resources||(p.civ={resources:{}}).resources;
    let reward={},tier='common';
    // Seeded rarity adds meaningful variation without introducing save-state randomness.
    const roll=hash(String(g.seed)+':'+p.id+':'+coord+':discovery').readUInt32BE(0)%100;
    tier=special?(roll<8?'legendary':roll<38?'rare':'uncommon'):(roll<3?'legendary':roll<15?'rare':roll<42?'uncommon':'common');
    const payout={common:{credits:16,research:5},uncommon:{credits:26,research:9},rare:{credits:44,research:18},legendary:{credits:78,research:34}};
    if(special){tier=tier==='common'?'uncommon':tier;const v=payout[tier];reward={research:v.research+8,credits:v.credits+12};p.research=(p.research||0)+reward.research;resources.credits=(resources.credits||0)+reward.credits;}
    else if(system){const v=payout[tier];reward={credits:v.credits,research:v.research};resources.credits=(resources.credits||0)+v.credits;p.research=(p.research||0)+v.research;}
    else if(deposit){const key=({'titanium':'alloys','helium':'credits','xenocrystal':'crystals','rare-earth':'research'})[tile.res]||tile.res;const amount=tier==='legendary'?36:tier==='rare'?24:tier==='uncommon'?16:10;reward={[key]:amount};if(key==='research')p.research=(p.research||0)+amount;else resources[key]=(resources[key]||0)+amount;}
    const kind=special?'anomaly':system?'star_system':'resource_deposit';
    lf.discoveries[id]={id,ownerPid:p.id,coordinate:coord,kind,tier,name:special?String(tile.special.kind||'Unknown anomaly').replaceAll('_',' '):system?(tile.sys?.n||'Uncharted system'):String(tile.res)+' deposit',turn,reward,claimed:true};
    addHistory(lf,turn,'discovery',`${p.civ?.name||p.name} catalogued ${lf.discoveries[id].name}; survey teams secured ${Object.entries(reward).map(([k,v])=>v+' '+k).join(', ')}.`);
    g.log=g.log||[];g.log.unshift({turn,text:`FRONTIER DISCOVERY — ${lf.discoveries[id].name}: ${Object.entries(reward).map(([k,v])=>'+'+v+' '+k).join(', ')}.`,kind:'event'});
   }
  }
 }
 // Independent powers have their own small autonomous agenda and can expand without player contact.
 const ai=g.galaxy?.aiEmpires?.roster||[];
 for(const civ of ai.filter(x=>x.independent)){
   civ.frontier=(civ.frontier||{colonies:0,exploration:0,trade:0,stability:70});
   const f=civ.frontier; if(turn>0&&turn%3===0){f.exploration+=1+(hash(`${g.seed}:${civ.id}:${turn}`).readUInt8(0)%2);if(f.exploration%3===0)f.colonies++;f.trade+=1;f.stability=clamp(f.stability+(f.colonies>2?1:-1),20,100);civ.frontier.lastAction=pick(g.seed,['surveyed an outer system','founded a frontier outpost','opened a trade exchange','reinforced a border station','funded a scientific expedition'],`${civ.id}:${turn}`);}
 }
 // One lightweight galactic event every six cycles. Events are deterministic per campaign seed.
 if(turn>0&&turn%6===0&&lf.lastEventTurn!==turn){const ev=pick(g.seed,EVENTS,`event:${turn}`),record={id:`event-${turn}`,turn,title:ev[0],description:ev[1],resource:ev[2],impact:ev[3],resolved:false};lf.events.unshift(record);lf.events=lf.events.slice(0,12);lf.lastEventTurn=turn;addHistory(lf,turn,'event',`${ev[0]}: ${ev[1]}`);for(const p of g.players||[]){p.civ=p.civ||{};p.civ.resources=p.civ.resources||{};if(ev[2]==='research')p.research=(p.research||0)+Math.max(0,ev[3]);else if(p.civ.resources[ev[2]]!==undefined)p.civ.resources[ev[2]]=Math.max(0,p.civ.resources[ev[2]]+ev[3]);}}
 // Mercenary contracts have real upkeep and expire; forces are not permanent free units.
 for(const f of [...(g.fleets||[])].filter(x=>x.mercenary&&x.playerId)){const p=(g.players||[]).find(x=>x.id===f.playerId);if(!p)continue;if(turn>=f.contractUntil){g.fleets=g.fleets.filter(x=>x!==f);addHistory(lf,turn,'mercenary',`${f.name} contract expired and the unit returned to its employer.`);continue;}const wallet=p.civ?.resources||{};if((wallet.credits||0)<(f.mercenaryUpkeep||0)){g.fleets=g.fleets.filter(x=>x!==f);addHistory(lf,turn,'mercenary',`${f.name} contract ended after its upkeep could not be paid.`);}else wallet.credits-=(f.mercenaryUpkeep||0);}
 // Corporations evolve their capital and influence, creating competing private-sector powers.
 for(const corp of lf.corporations){if(turn>0&&turn%4===0){corp.capital=Math.max(0,corp.capital+Math.round((corp.influence||10)*.35));corp.influence=clamp(corp.influence+(corp.sector==='science'?2:1),0,100);if(corp.capital>900)corp.level=Math.min(5,corp.level+1);}}
 // Planetary health, alien ecosystems and civil stability are visible, gradual campaign state.
 for(const c of g.colonies||[]){const p=lf.planetary[c.id];if(!p)continue;p.development=Math.min(100,(p.development||0)+Math.max(0,(c.pop||1)-1)*.15+(c.buildings||[]).length*.08);p.environment=clamp((p.environment||100)-(c.pop>6?.15:0)+(c.buildings||[]).includes('biosphere')?.25:0,0,100);p.stability=clamp((p.stability||75)+(c.pop>4?-0.1:0)+((c.buildings||[]).includes('housing')?.15:0),0,100);p.ecosystem=p.ecosystem||{biodiversity:70,adaptation:0,alienLife:pick(g.seed,['microbial mats','silicate grazers','floating reef colonies','subsurface megafauna','no confirmed native life'],c.id)};p.ecosystem.biodiversity=clamp(p.ecosystem.biodiversity+(p.environment>80?.15:-.25),0,100);if(p.stability<28&&!p.rebellion&&c.ownerPid){p.rebellion={startedTurn:turn,severity:1};p.stability=Math.max(0,p.stability-8);addHistory(lf,turn,'rebellion',`Civil unrest erupts on ${c.name||'a colony'}. Local factions demand autonomy.`);}else if(p.rebellion&&p.stability>45){p.rebellion=null;addHistory(lf,turn,'recovery',`Civil order restored on ${c.name||'a colony'}.`);}}
 // Scientific rivalries emerge when independent powers approach the player's technology count.
 for(const p of g.players||[]){const own=(p.techs||[]).length;for(const civ of ai.filter(x=>x.independent)){const count=(civ.techs||[]).length,key=`${p.id}:${civ.id}`;if(Math.abs(own-count)<=2&&own>=3){lf.rivalries[key]=lf.rivalries[key]||{playerId:p.id,civilizationId:civ.id,score:0,startedTurn:turn};lf.rivalries[key].score=Math.min(100,lf.rivalries[key].score+1);}}}
 // Great works progress only when supplied by a real player treasury; completion is campaign-persistent.
 for(const w of lf.works.filter(x=>x.status==='building')){w.progress=Math.min(w.required,w.progress+1);if(w.progress>=w.required){w.status='complete';w.completedTurn=turn;addHistory(lf,turn,'wonder',`${w.name} completed. ${w.effect}.`);g.log=g.log||[];g.log.unshift({t:Date.now(),turn,text:`GALACTIC GREAT WORK COMPLETE: ${w.name}. ${w.effect}.`,kind:'event'});g.fx=g.fx||[];g.fxSeq=(g.fxSeq||0)+1;g.fx.push({id:g.fxSeq,type:'banner',text:'GALACTIC GREAT WORK',sub:w.name,color:'#ffd166'});}}
 // Ancient-history fragments build a coherent mystery rather than random one-off loot.
 const totalRegions=Object.keys(lf.regions).length, explored=Object.keys(g.explored||{}).length;
 if(totalRegions>=3&&explored>=60&&!lf.ancient.revealed){lf.ancient.revealed=true;lf.ancient.fragments=['The First Expansion','The Silence Between Cycles','The Architect Protocol'];addHistory(lf,turn,'ancient','Three independent archives align. A previous galactic civilization may have engineered the frontier itself.');}
 if(explored>=120&&totalRegions>=6&&!lf.beyond.unlocked){lf.beyond.unlocked=true;lf.beyond.unlockedTurn=turn;addHistory(lf,turn,'beyond','THE BEYOND unlocked: new physics, regions and civilizations lie beyond mapped space.');g.log=g.log||[];g.log.unshift({t:Date.now(),turn,text:'THE BEYOND: Deep-space instruments detect a second frontier beyond known galactic structure.',kind:'event'});}
 // Campaign milestones are one-time and never overwrite achievements or saves.
 const checks=[['first_colony',(g.colonies||[]).some(c=>c.ownerPid),'First colony established'],['orbital_age',(g.colonies||[]).some(c=>(c.buildings||[]).includes('shipyard')),'Orbital industry established'],['interstellar_network',(g.colonies||[]).filter(c=>c.ownerPid).length>=3,'Interstellar colony network established'],['deep_frontier',totalRegions>=5,'Five frontier regions charted'],['ancient_truth',lf.ancient.revealed,'The ancient history decoded'],['beyond',lf.beyond.unlocked,'The Beyond reached']];
 for(const [id,ok,label] of checks)if(ok&&!lf.milestones[id]){lf.milestones[id]={turn,label};addHistory(lf,turn,'milestone',`CIVILIZATION MILESTONE: ${label}.`);}
}
function firstContact(g,pid,civId,approach){const lf=ensure(g),p=g.players.find(x=>x.id===pid);if(!p)throw Error('Captain not found.');const civ=(g.galaxy?.aiEmpires?.roster||[]).find(x=>x.id===civId&&x.independent);if(!civ)throw Error('That independent civilization is not available for contact.');const prior=lf.firstContacts[civId]||{status:'unknown',language:0,trust:0,exchanges:[]};if(prior.status==='allied')throw Error('This civilization is already allied with you.');const modes=['science','trade','culture','defense'];if(!modes.includes(approach))throw Error('Choose a valid first-contact approach.');const cost={science:{credits:35,research:10},trade:{credits:60},culture:{influence:20},defense:{alloys:25,credits:20}}[approach];for(const[k,v]of Object.entries(cost)){if(k==='research'){if((p.research||0)<v)throw Error(`Requires ${v} research.`);}else if((p.civ.resources[k]||0)<v)throw Error(`Requires ${v} ${k}.`);}for(const[k,v]of Object.entries(cost)){if(k==='research')p.research-=v;else p.civ.resources[k]-=v;}prior.language=clamp(prior.language+(approach==='science'?25:approach==='culture'?18:8),0,100);prior.trust=clamp(prior.trust+(approach==='trade'?18:approach==='defense'?14:approach==='culture'?12:8),0,100);prior.exchanges.push({turn:g.turn,approach});prior.status=prior.language>=70&&prior.trust>=55?'translated':prior.language>=25?'contact':'signal';lf.firstContacts[civId]=prior;addHistory(lf,g.turn,'contact',`${p.civ.name||p.name} initiated ${approach} contact with ${civ.name||civId}.`);return {contact:prior,civilization:{id:civ.id,name:civ.name||civ.id}};}
function startWork(g,pid,workId){const lf=ensure(g),p=g.players.find(x=>x.id===pid),def=WORKS.find(x=>x.id===workId);if(!p||!def)throw Error('Select a valid Great Work.');if(lf.works.some(x=>x.id===workId&&x.status!=='destroyed'))throw Error('This Great Work already exists in this campaign.');for(const[k,v]of Object.entries(def.cost))if((p.civ.resources[k]||0)<v)throw Error(`Requires ${v} ${k}.`);for(const[k,v]of Object.entries(def.cost))p.civ.resources[k]-=v;const w={id:def.id,name:def.name,desc:def.desc,effect:def.effect,ownerPid:pid,cost:{...def.cost},progress:0,required:def.turns,status:'building',startedTurn:g.turn};lf.works.push(w);addHistory(lf,g.turn,'wonder',`${p.civ.name||p.name} began construction of ${w.name}.`);return w;}
function hireMercenary(g,pid,offerId){const lf=ensure(g),p=g.players.find(x=>x.id===pid),offer=lf.mercenaryOffers.find(x=>x.id===offerId);if(!p||!offer)throw Error('Mercenary contract is unavailable.');if((p.civ.resources.credits||0)<offer.cost)throw Error(`Requires ${offer.cost} credits.`);const home=g.colonies.find(c=>c.ownerPid===pid);if(!home)throw Error('Establish a colony before hiring mercenary forces.');p.civ.resources.credits-=offer.cost;const f={id:`merc-${crypto.randomUUID()}`,owner:'terran',playerId:pid,name:offer.name,type:'Mercenary '+offer.role,domain:'space',q:home.q,r:home.r,hp:offer.hp,maxHp:offer.hp,shield:Math.floor(offer.hp*.2),maxShield:Math.floor(offer.hp*.2),atk:offer.atk,move:offer.move,vision:2,range:1,mp:0,ap:0,mercenary:true,mercenaryUpkeep:offer.upkeep,contractUntil:g.turn+8,orders:{mode:'none',route:[]}};g.fleets.push(f);addHistory(lf,g.turn,'mercenary',`${p.civ.name||p.name} hired ${offer.name} for an eight-cycle contract.`);return {fleet:f,contractUntil:f.contractUntil};}
function publicState(g){const lf=ensure(g);return {regions:Object.values(lf.regions),events:lf.events,news:lf.news.slice(0,20),firstContacts:lf.firstContacts,works:lf.works.map(w=>({...w})),milestones:lf.milestones,corporations:lf.corporations,mercenaryOffers:lf.mercenaryOffers,rivalries:Object.values(lf.rivalries),ancient:lf.ancient,beyond:lf.beyond,planetary:lf.planetary,history:lf.history.slice(0,30),discoveries:Object.values(lf.discoveries).slice(-60),independentCivilizations:(g.galaxy?.aiEmpires?.roster||[]).filter(x=>x.independent).map(c=>({id:c.id,name:c.name,government:c.government,frontier:c.frontier||{},credits:c.credits,military:c.military,techs:(c.techs||[]).length}))};}
module.exports={ensure,tick,firstContact,startWork,hireMercenary,publicState,WORKS};
