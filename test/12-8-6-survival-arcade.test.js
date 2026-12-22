'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Engine=require('../engine');
const fs=require('node:fs');
const path=require('node:path');

test('starter protection reduces incoming damage and prevents early fleet destruction',()=>{
  const ship={owner:'terran',newCaptainShield:true,hp:12,shield:0};
  const dealt=Engine.applyDamage(ship,20);
  assert.equal(dealt,8);
  assert.equal(ship.hp,4);
  Engine.applyDamage(ship,30);
  assert.equal(ship.hp,1);
  assert.equal(ship.lastDamage.protected,true);
});

test('normal fleets remain destructible after starter protection expires',()=>{
  const ship={owner:'terran',newCaptainShield:false,hp:12,shield:0};
  Engine.applyDamage(ship,20);
  assert.equal(ship.hp,0);
});

test('Academy presents playable games instead of click-through answer quizzes',()=>{
  const ui=fs.readFileSync(path.join(__dirname,'../public/play.js'),'utf8');
  assert.match(ui,/sfDogfightCanvas/);
  assert.match(ui,/wireDogfight\(ap\)/);
  assert.match(ui,/sfRunnerCanvas/);
  assert.doesNotMatch(ui,/data-academy-answer/);
  assert.doesNotMatch(ui,/data-coef-token/);
});

test('new captains begin with protected Captain Ship, Commander Ship and Settler Convoy',()=>{
  const g=Engine.createGame(81286,[{name:'Test Captain',class:'Vanguard'}]);
  const p=g.players[0],owned=g.fleets.filter(f=>f.playerId===p.id);
  assert.ok(owned.some(f=>f.design==='captain_ship'&&f.newCaptainShield));
  assert.ok(owned.some(f=>f.design==='commander_ship'&&f.newCaptainShield));
  assert.ok(owned.some(f=>f.unitDesign==='settler'&&f.newCaptainShield));
});
