'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../engine');
const M=require('../multiplayer_campaign');

test('11.1 campaign uses shared galaxy progression with independent player story state',()=>{
  const g=E.createGame(110101,[]);
  const a=E.addPlayer(g,'First Captain','Vanguard',{});
  M.onPlayerJoin(g,a,{lateJoin:false});
  const b=E.addPlayer(g,'Second Captain','Scout',{frontierJoin:true});
  M.onPlayerJoin(g,b,{lateJoin:true});
  assert.equal(g.multiplayerCampaign.progression,'shared_galaxy');
  assert.equal(g.multiplayerCampaign.lateJoin,'generated_frontier');
  assert.ok(b.frontierRegionId);
  assert.equal(g.multiplayerCampaign.frontiers[0].playerId,b.id);
  assert.equal(g.multiplayerCampaign.frontiers[0].status,'unsettled');
  assert.equal(g.multiplayerCampaign.playerStories[a.id].personalAct,'silent_frontier');
  assert.equal(g.multiplayerCampaign.playerStories[b.id].personalAct,'silent_frontier');
  assert.equal(g.multiplayerCampaign.chronicle.some(x=>x.id===`late-join:${b.id}`),true);
});

test('11.1 shared acts unlock from galaxy milestones and never regress',()=>{
  const g=E.createGame(110102,[]),p=E.addPlayer(g,'Milestone Captain','Vanguard',{});
  M.onPlayerJoin(g,p,{lateJoin:false});
  g.factions.helix.met=true; M.tick(g);
  assert.equal(g.multiplayerCampaign.currentAct,'first_neighbors');
  g.livingFrontier={regions:{a:{},b:{},c:{},d:{}},ancient:{revealed:true},beyond:{unlocked:false}};
  M.tick(g); assert.equal(g.multiplayerCampaign.currentAct,'ancient_network');
  g.doom.spawned=true; M.tick(g); assert.equal(g.multiplayerCampaign.currentAct,'awakening');
  g.livingFrontier.beyond.unlocked=true; M.tick(g); assert.equal(g.multiplayerCampaign.currentAct,'beyond');
  g.livingFrontier.beyond.unlocked=false; g.doom.spawned=false; M.tick(g);
  assert.equal(g.multiplayerCampaign.currentAct,'beyond');
});

test('11.1 campaign migration is additive for existing saves',()=>{
  const g=E.createGame(110103,[]);
  delete g.multiplayerCampaign;
  const mc=M.ensure(g);
  assert.equal(mc.progression,'shared_galaxy');
  assert.equal(mc.lateJoin,'generated_frontier');
  assert.ok(mc.acts.silent_frontier);
});
