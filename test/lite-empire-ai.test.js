'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../engine');
const G=require('../galaxy');

test('Lite empire planning is optional and defaults to non-blocking hybrid settings',()=>{
 const g=E.createGame(5150,[],{});G.applyToGame(g,G.generate({seed:5150,enemies:6}));
 assert.equal(g.galaxy.aiEmpires.roster.length,6);
 assert.equal(g.galaxy.aiEmpires.independent,true);
 assert.equal(g.galaxy.aiEmpires.llmPlans,undefined);
});
test('validated strategic focus changes actual autonomous empire economy and development',()=>{
 const g=E.createGame(5151,[],{});G.applyToGame(g,G.generate({seed:5151,enemies:6}));
 const empire=g.galaxy.aiEmpires.roster.find(x=>!x.factionId);assert.ok(empire);
 const baseline=empire.credits;g.galaxy.aiEmpires.llmPlans={[empire.id]:{focus:'economy',stance:'pragmatic',reason:'Build a trade base',updatedTurn:0}};
 g.turn=2;G.tick(g,{log:E.log,fx:E.fx});
 assert.equal(empire.focus,'economy');assert.ok(empire.credits>baseline+18+empire.territory*2-2);
});
test('strategic focus for the Syndicate modifies its economic behavior without model dependency',()=>{
 const g=E.createGame(5152,[],{});G.applyToGame(g,G.generate({seed:5152}));
 const a=g.factions.syndicate.aiCiv,credits=a.credits;g.galaxy.aiEmpires.llmPlans={syndicate:{focus:'economy',stance:'assertive',reason:'Control the markets',updatedTurn:0}};
 g.turn=2;G.tick(g,{log:E.log,fx:E.fx});assert.equal(a.focus,'economy');assert.ok(a.credits>credits+22);
});
test('Lite LLM planner validates its response and stores only known empire focus choices',async()=>{
 const AI=require('../ai');const g=E.createGame(5153,[],{});G.applyToGame(g,G.generate({seed:5153,enemies:5}));
 g.turn=4;const empire=g.galaxy.aiEmpires.roster[0],oldFetch=global.fetch;
 global.fetch=async()=>({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({plans:[{id:empire.id,focus:'research',stance:'cautious',reason:'Unlock advanced navigation'},{id:'made_up_empire',focus:'military',stance:'assertive'}]})}}]})});
 try{const plans=await AI.planEmpires(g,{enabled:true,empireAI:'hybrid',baseUrl:'http://ollama:11434/v1',empireModel:'llama3.2:3b',empireDecisionInterval:4,empireTimeoutMs:3000});assert.equal(plans.length,1);assert.equal(g.galaxy.aiEmpires.llmPlans[empire.id].focus,'research');assert.equal(g.galaxy.aiEmpires.llmPlans.made_up_empire,undefined);}finally{global.fetch=oldFetch;}
});

test('Lite planner permits only one in-flight model request even when turns advance quickly',async()=>{
 const AI=require('../ai');const g=E.createGame(5154,[],{});G.applyToGame(g,G.generate({seed:5154,enemies:4}));g.turn=4;
 const oldFetch=global.fetch;let calls=0,release;
 global.fetch=()=>{calls++;return new Promise(resolve=>{release=()=>resolve({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({plans:[{id:g.galaxy.aiEmpires.roster[0].id,focus:'economy',stance:'pragmatic'}]})}}]})});});};
 const settings={enabled:true,empireAI:'hybrid',baseUrl:'http://ollama:11434/v1',empireModel:'llama3.2:3b',empireDecisionInterval:1,empireTimeoutMs:3000};
 try{const first=AI.planEmpires(g,settings);await new Promise(r=>setImmediate(r));g.turn=5;const second=await AI.planEmpires(g,settings);assert.equal(second,null);assert.equal(calls,1);release();const result=await first;assert.equal(result.length,1);assert.equal(g.galaxy.aiEmpires.llmPlans[g.galaxy.aiEmpires.roster[0].id].updatedTurn,4);}finally{global.fetch=oldFetch;}
});

test('Lite planner discards plans that arrive after their campaign snapshot is stale',async()=>{
 const AI=require('../ai');const g=E.createGame(5155,[],{});G.applyToGame(g,G.generate({seed:5155,enemies:4}));g.turn=4;
 const oldFetch=global.fetch;global.fetch=async()=>({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({plans:[{id:g.galaxy.aiEmpires.roster[0].id,focus:'military',stance:'assertive'}]})}}]})});
 try{const pending=AI.planEmpires(g,{enabled:true,empireAI:'hybrid',baseUrl:'http://ollama:11434/v1',empireModel:'llama3.2:3b',empireDecisionInterval:1,empireTimeoutMs:3000});g.turn=6;const result=await pending;assert.equal(result,null);assert.equal(g.galaxy.aiEmpires.llmPlans,undefined);}finally{global.fetch=oldFetch;}
});
