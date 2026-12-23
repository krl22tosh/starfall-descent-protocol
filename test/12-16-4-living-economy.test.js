'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../engine');
const Frontier=require('../living_frontier');
const Economy=require('../economy');
const Galaxy=require('../galaxy');

test('12.16.4 a captain receives one persistent reward when personally charting a meaningful sector',()=>{
 const g=E.createGame(121604,[{name:'Surveyor',class:'Scout'}]),p=g.players[0];
 const tile=Object.values(g.tiles).find(t=>t.t==='system'&&t.sys);
 assert.ok(tile);
 g.playerExplored=g.playerExplored||{};g.playerExplored[p.id]={[tile.q+','+tile.r]:1};
 const before=p.civ.resources.credits;
 Frontier.tick(g);
 const after=p.civ.resources.credits;
 assert.ok(after>before,'surveying a star system should award credits');
 const state=Frontier.publicState(g);
 assert.ok(state.discoveries.some(d=>d.ownerPid===p.id&&d.coordinate===tile.q+','+tile.r));
 Frontier.tick(g);
 assert.equal(p.civ.resources.credits,after,'repeated cycle scans must not duplicate the reward');
});

test('12.16.4 independent AI empires establish real map holdings rather than only incrementing abstract territory',()=>{
 const g=E.createGame(121605,[{name:'Captain',class:'Scout'}]);
 const x=Galaxy.ensure(g);
 x.aiEmpires.roster=[{id:'ai_test',name:'Test Compact',independent:true,factionId:null,agenda:'territorial expansion',credits:500,alloys:120,research:0,techs:[],exploredSystems:0,territory:4,military:80,alliances:[],wars:[],lastAction:1}];
 x.aiEmpires.frontierSettlements=[];x.aiEmpires.lastSimulatedTurn=0;g.turn=5;
 Galaxy.tick(g,{log:()=>{},fx:()=>{}});
 const empire=x.aiEmpires.roster[0];
 assert.equal(empire.frontierSettlements.length,1);
 const holding=empire.frontierSettlements[0],tile=g.tiles[holding.coordinate];
 assert.equal(tile.own,'ai:ai_test');
 assert.equal(tile.aiSettlement.empireId,'ai_test');
});

test('12.16.4 economic feedback exposes colony output, net food balance, and shortage alerts',()=>{
 const g={turn:8,phase:'play',paused:false,players:[{id:'p1',civ:{resources:{credits:100,alloys:20,crystals:10,food:1,influence:5}}}],colonies:[{id:'c1',ownerPid:'p1',name:'Lowland',pop:12,buildings:[],specialty:'balanced'}]};
 Economy.tick(g,30);
 const p=g.players[0],report=Economy.publicState(g,'p1');
 assert.ok(report.feedback);
 assert.equal(report.feedback.cities[0].id,'c1');
 assert.ok(report.realTimeNet.food<0,'large population without food specialization should show a food deficit');
 assert.ok(report.feedback.alerts.some(a=>a.resource==='food'));
 assert.ok(report.market.food);
});
