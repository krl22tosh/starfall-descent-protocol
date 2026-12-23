'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Galaxy=require('../galaxy');
const Surge=require('../surge');
const E=require('../engine');

test('12.18 shared TV theatre disables scrollable information cards',()=>{const css=fs.readFileSync(path.join(__dirname,'..','public','tv-ui.css'),'utf8');const block=css.slice(css.lastIndexOf('12.18.0'));assert.match(block,/#side \.card,#side \.card\.grow\{[^}]*overflow:hidden!important/s);assert.match(block,/#council\{overflow:hidden!important/);});
test('12.18 catalogue includes twenty distinct Leviathan species',()=>{const names=['Starborn Leviathan','World Eater','Void Stalker','Swarm Mother','Reality Breaker','Ironback','Star Jelly','Crystal Wyrm','Void Whale','Worldroot','Machine God','Void Hydra','Web Weaver','Nova Phoenix','Abyssal Lure','Rift Manta','Galaxy Burrower','Dark Matter Colossus','Ancient Sovereign','The Unmaker'];const roster=Galaxy.THREAT_CATALOG.filter(x=>names.includes(x.name));assert.equal(roster.length,20);assert.equal(new Set(roster.map(x=>x.id)).size,20);});
test('12.18 Leviathan lance resolves one untimed strategic order per captain',()=>{const g=E.createGame(1218001,[{name:'A',class:'Vanguard'},{name:'B',class:'Technician'}]);const s=Surge.start(g,'lance');assert.equal(s.variant,'strategy');assert.equal(s.endAt,null);s.startAt=Date.now()-1;Surge.tick(g);Surge.choose(g,g.players[0].id,'contain');assert.equal(g.surge.progress,1);assert.equal(g.surge.status,'live');Surge.choose(g,g.players[1].id,'engage');assert.equal(g.surge.status,'done');assert.match(g.surge.result.text,/Strategic response/);});
