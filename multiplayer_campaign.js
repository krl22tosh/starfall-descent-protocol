'use strict';

const ACTS = [
  { id:'silent_frontier', title:'I — Silent Frontier', summary:'Explore, establish a homeworld and follow the first ancient signals.', gate:'campaign_start' },
  { id:'first_neighbors', title:'II — First Neighbors', summary:'Encounter independent civilizations and shape first contact, trade and diplomacy.', gate:'first_contact' },
  { id:'ancient_network', title:'III — Ancient Network', summary:'Trace the precursor network, recover its knowledge and contest its gateways.', gate:'ancient_network' },
  { id:'awakening', title:'IV — The Awakening', summary:'Respond to reactivated threats through research, diplomacy, containment or war.', gate:'awakening' },
  { id:'beyond', title:'V — The Beyond', summary:'Cross the frontier of known space and continue into the unknown.', gate:'beyond' }
];
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
function ensure(g) {
  const mc = g.multiplayerCampaign || (g.multiplayerCampaign = {});
  mc.mode = 'shared';
  mc.progression = 'shared_galaxy';
  mc.lateJoin = 'generated_frontier';
  mc.currentAct = mc.currentAct || 'silent_frontier';
  mc.acts = mc.acts || { silent_frontier:{unlockedTurn:1,unlockedAt:'Campaign founded'} };
  mc.frontiers = Array.isArray(mc.frontiers) ? mc.frontiers : [];
  mc.playerStories = mc.playerStories || {};
  mc.chronicle = Array.isArray(mc.chronicle) ? mc.chronicle : [];
  mc.lastEvaluatedTurn = Number.isInteger(mc.lastEvaluatedTurn) ? mc.lastEvaluatedTurn : 0;
  for (const p of g.players || []) {
    mc.playerStories[p.id] = mc.playerStories[p.id] || { playerId:p.id, joinedTurn:p.joinedAtTurn || 1, personalAct:'silent_frontier', milestones:[], completedMissions:[], lastUpdatedTurn:g.turn || 1 };
  }
  return mc;
}
function record(mc, turn, id, title, detail) {
  if (mc.chronicle.some(x=>x.id===id)) return;
  mc.chronicle.unshift({id,turn,title,detail});
  mc.chronicle = mc.chronicle.slice(0,80);
}
function unlock(mc, act, turn, reason) {
  if (mc.acts[act.id]) return;
  mc.acts[act.id] = {unlockedTurn:turn,unlockedAt:reason};
  mc.currentAct = act.id;
  record(mc,turn,`act:${act.id}`,`${act.title} unlocked`,reason);
}
function tick(g) {
  const mc=ensure(g), turn=g.turn||1;
  const firstContact = Object.values(g.factions||{}).some(f=>f.met) || Object.values(g.galaxy?.aiEmpires?.roster||[]).some(c=>c.firstContact||c.met) || Object.values(g.playerDiplomacy||{}).some(d=>d.status&&d.status!=='neutral');
  const lf=g.livingFrontier||{};
  const regions=Object.keys(lf.regions||{}).length;
  const explored=Object.keys(g.explored||{}).length;
  const ancient=!!(lf.ancient?.revealed || lf.beyond?.unlocked || g.mysteries?.some(m=>m.discovered));
  const awakening=!!(g.doom?.spawned || g.doom?.defeated || g.fleets?.some(f=>f.owner==='leviathan'&&f.hp>0) || (g.worldEvents||[]).some(e=>/awakening|leviathan|precursor threat/i.test(`${e.title||''} ${e.text||''}`)));
  const beyond=!!lf.beyond?.unlocked;
  if(firstContact) unlock(mc,ACTS[1],turn,'A civilization has made contact with another galactic power.');
  if(ancient || regions>=4 || explored>=300) unlock(mc,ACTS[2],turn,'Ancient-network evidence or sufficient frontier exploration has been confirmed.');
  if(awakening) unlock(mc,ACTS[3],turn,'An ancient or existential threat has entered the shared galaxy.');
  if(beyond) unlock(mc,ACTS[4],turn,'The Beyond has been reached.');
  mc.currentAct = [...ACTS].reverse().find(a=>mc.acts[a.id])?.id || 'silent_frontier';
  mc.lastEvaluatedTurn=turn;
  for(const p of g.players||[]){
    const story=mc.playerStories[p.id]||(mc.playerStories[p.id]={playerId:p.id,joinedTurn:p.joinedAtTurn||1,personalAct:'silent_frontier',milestones:[],completedMissions:[],lastUpdatedTurn:turn});
    const ownColonies=(g.colonies||[]).filter(c=>c.ownerPid===p.id).length;
    const ownExplored=(g.fleets||[]).filter(f=>f.owner==='terran'&&f.playerId===p.id).reduce((n,f)=>n+1,0);
    if(ownColonies&&!story.milestones.includes('homeworld_established'))story.milestones.push('homeworld_established');
    if(ownExplored>=1&&!story.milestones.includes('expedition_deployed'))story.milestones.push('expedition_deployed');
    const personal = beyond&&ownColonies?'beyond':awakening&&ownColonies?'awakening':ancient&&ownColonies?'ancient_network':firstContact&&ownColonies?'first_neighbors':'silent_frontier';
    const order=ACTS.map(a=>a.id); if(order.indexOf(personal)>order.indexOf(story.personalAct||'silent_frontier'))story.personalAct=personal;
    story.lastUpdatedTurn=turn;
  }
}
function onPlayerJoin(g,p,{lateJoin=false}={}) {
  const mc=ensure(g),turn=g.turn||1,flag=g.fleets.find(f=>f.id===p.fleetId);
  const story=mc.playerStories[p.id]={playerId:p.id,joinedTurn:turn,personalAct:'silent_frontier',milestones:['expedition_deployed'],completedMissions:[],lastUpdatedTurn:turn,lateJoin};
  if(lateJoin&&flag){
    const tile=g.tiles[`${flag.q},${flag.r}`]||{};
    const region={id:`frontier-${p.id}`,playerId:p.id,center:{q:flag.q,r:flag.r},radius:7,systemName:tile.sys?.n||'Uncharted Reach',createdTurn:turn,resourceRich:true,status:'unsettled'};
    mc.frontiers.push(region);
    record(mc,turn,`late-join:${p.id}`,`${p.civ?.name||p.name} arrives in the frontier`,`A newly assigned frontier region near ${region.systemName} has been reserved for this civilization. It begins with an expedition flagship and settler, not a free colony.`);
    p.frontierRegionId=region.id;
    p.campaignBriefing={type:'late_join',sharedAct:mc.currentAct,regionId:region.id,summary:`The galaxy has advanced to ${ACTS.find(a=>a.id===mc.currentAct)?.title||'the current era'}. Your expedition enters a newly assigned frontier; earlier events are recorded in the Galactic Chronicle.`};
    
  } else {
    record(mc,turn,`join:${p.id}`,`${p.civ?.name||p.name} joins the expedition`,'A new civilization has entered the shared galaxy.');
  }
  tick(g);
  return story;
}
function publicState(g) {
  const mc=ensure(g);
  return {mode:mc.mode,progression:mc.progression,lateJoin:mc.lateJoin,currentAct:mc.currentAct,acts:ACTS.map(a=>({...a,unlocked:!!mc.acts[a.id],...(mc.acts[a.id]||{})})),frontiers:mc.frontiers.map(x=>({...x})),playerStories:Object.values(mc.playerStories).map(x=>({...x,milestones:[...(x.milestones||[])]})),chronicle:mc.chronicle.slice(0,30),lateJoinPolicy:{type:'generated_frontier',startingForce:'flagship_and_settler',freeColony:false,hostOverride:false}};
}
module.exports={ACTS,ensure,tick,onPlayerJoin,publicState};
