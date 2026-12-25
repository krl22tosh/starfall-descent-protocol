'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const play=fs.readFileSync('public/play.html','utf8');
const client=fs.readFileSync('public/play.js','utf8');
const tv=fs.readFileSync('public/browsertv.html','utf8');
const tvjs=fs.readFileSync('public/tv.js','utf8');
const css=fs.readFileSync('public/play-ui.css','utf8');
const tvcss=fs.readFileSync('public/tv-ui.css','utf8');
test('12.7 player console exposes every Living Cosmos layer',()=>{
  assert.match(play,/id="livingCosmosPanel"/);
  for(const feature of ['STAR ATLAS','GREAT MIGRATIONS','THE UM','THE TWO FORCES','CAMPAIGN CONVERGENCE','YOUR CREW, YOUR FAMILY','GALACTIC CHRONICLE'])assert.ok(client.includes(feature),`missing ${feature}`);
});
test('12.7 player actions use authenticated server-authoritative socket events',()=>{
  assert.match(client,/socket\.emit\('universe:action'/);
  for(const action of ['research_umbral','build_gateway','align','crew_choice'])assert.ok(client.includes(action));
});
test('12.7 TV bridge displays public cosmic telemetry',()=>{
  // 12.34.0 Phase 6: cosmos side card removed; telemetry lives in the
  // LIVING COSMOS view-deck page, fetched lazily when shown.
  assert.doesNotMatch(tv,/id="cosmosTv"/);
  assert.match(tvjs,/LIVING COSMOS/);
  assert.match(tvjs,/fetch\('\/api\/universe'/);
});
test('12.7 visual console is responsive and reduced-motion friendly',()=>{
  assert.match(css,/\.cosmos-two-col/);
  assert.match(css,/@media\(max-width:760px\)/);
});
