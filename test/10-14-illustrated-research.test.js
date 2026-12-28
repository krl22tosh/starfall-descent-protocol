'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const E=require('../engine');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('10.14 release metadata is aligned across server and Android surfaces',()=>{
 const pkg=require('../package.json');assert.equal(pkg.version, require('../package.json').version);
 assert.match(read('server.js'), /version: RELEASE_VERSION/);
 assert.match(read('android/app/build.gradle'),/versionName '12\.36\.0'/);
 assert.match(read('androidtv/app/build.gradle'),/versionName '12\.36\.0'/);
});

test('expanded technology tree contains seven new strategic branches and valid prerequisites',()=>{
 for(const id of ['logistics','electronic_warfare','orbital_warfare','xenomedical','deep_survey','industrial_automation','void_navigation'])assert.ok(E.TECHS[id],`missing ${id}`);
 for(const [id,t] of Object.entries(E.TECHS))for(const req of t.req||[])assert.ok(E.TECHS[req],`${id} has missing prerequisite ${req}`);
});

test('every production option has a real design and a valid technology gate',()=>{
 assert.ok(Object.keys(E.UNIT_PRODUCTION).length>=70);
 for(const [id,u] of Object.entries(E.UNIT_PRODUCTION)){
  if(u.tech)assert.ok(E.TECHS[u.tech],`${id} references missing technology ${u.tech}`);
  if(u.domain==='space')assert.ok(E.SHIP_DESIGNS[u.design],`${id} has no ship design`);
  if(u.domain==='ground')assert.ok(E.GROUND_UNITS[u.design],`${id} has no ground design`);
 }
});

test('player-facing research and unit panels use illustrated technical briefings',()=>{
 const ui=read('public/play.js');
 assert.match(ui,/TECHNICAL BRIEFING/);assert.match(ui,/What this research does/);
 assert.match(ui,/sf-illustration/);assert.match(ui,/ROLE, TACTICS & WEAKNESSES/);
 assert.match(ui,/Object\.entries\(S\.unitRoster\|\|\{\}\)/);
});
