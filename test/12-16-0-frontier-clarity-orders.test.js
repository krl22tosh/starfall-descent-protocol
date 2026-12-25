'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine');
const Turn = require('../turn');
const Economy = require('../economy');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('12.16.0 any unoccupied star system can be settled without Terraforming', () => {
  const g = E.createGame(1216001, []), p = E.addPlayer(g, 'Frontier Captain', 'Vanguard', {});
  const u = g.fleets.find(x => x.playerId === p.id && x.unitDesign === 'settler');
  const site = Object.values(g.tiles).find(t => t.t === 'system' && !g.colonies.some(c => c.q === t.q && c.r === t.r) && !g.strongholds.some(c => c.q === t.q && c.r === t.r));
  assert.ok(site);
  site.buildable = false; site.own = null; u.q = site.q; u.r = site.r; u.ap = 1;
  E.act(g, p, 'colonize', { unitId: u.id });
  const colony = g.colonies.find(c => c.ownerPid === p.id && c.q === site.q && c.r === site.r);
  assert.ok(colony); assert.ok(colony.planetPerk?.label); assert.equal(p.techs.includes('terraforming'), false);
  assert.equal(E.TECHS.terraforming,undefined); assert.equal(E.UNIT_PRODUCTION.terraformer,undefined);
});

test('12.16.0 city and resource tile territory do not passively generate research', () => {
  const g = E.createGame(1216002, []), p = E.addPlayer(g, 'Research Captain', 'Vanguard', {});
  const tile = Object.values(g.tiles).find(t => t.t === 'system');
  const c = { id:'research-source-test', name:'Quiet World', q:tile.q, r:tile.r, kind:'ruins', pop:2, tier:1, hp:50, maxHp:50, ownerPid:p.id, capital:true, buildings:[], buildingLevels:{}, queue:[], wonders:[] };
  g.colonies.push(c); tile.own = `player:${p.id}`;
  const deposit = Object.values(g.tiles).find(t => t.res && t.q !== tile.q && t.r !== tile.r);
  if (deposit) deposit.own = `player:${p.id}`;
  Turn.produce(g);
  assert.equal(p.researchIncome, 0);
  const before=p.research; Economy.tick(g,30); assert.equal(p.research,before,'real-time economy must not grant passive research');
});

test('12.16.0 mining installation requires owned territory and is typed by deposit', () => {
  const g = E.createGame(1216003, []), p = E.addPlayer(g, 'Mining Captain', 'Builder', {});
  const f = g.fleets.find(x => x.playerId === p.id && x.hp > 0);
  const tile = Object.values(g.tiles).find(t => t.res && !t.structure && !t.cityBuilding && !t.mine && !t.defense);
  assert.ok(tile); tile.own = null;
  assert.throws(() => E.act(g, p, 'buildStructure', { structure:'extractor', q:tile.q, r:tile.r }), /owned by your civilization/);
  tile.own = `player:${p.id}`; f.ap = 2;
  E.act(g, p, 'buildStructure', { structure:'extractor', q:tile.q, r:tile.r });
  assert.equal(tile.structure.id, 'extractor');
  assert.match(tile.structure.mineType, /Mine|Extractor/);
});

test('12.16.0 distant path order persists and reaches its selected destination over cycles', () => {
  const g = E.createGame(1216004, []), p = E.addPlayer(g, 'Path Captain', 'Scout', {});
  const u = g.fleets.find(x => x.playerId === p.id && x.unitDesign === 'settler');
  const target = E.SF.neighbors(u.q, u.r).find(t => g.tiles[E.SF.key(t.q,t.r)]?.t !== 'hole' && !g.fleets.some(x => x !== u && x.hp > 0 && x.q === t.q && x.r === t.r));
  assert.ok(target);
  E.act(g, p, 'unitOrder', { id:u.id, order:'path', q:target.q, r:target.r });
  assert.equal(u.orders.mode, 'path'); assert.deepEqual(u.orders.target, target);
  Turn.executePlayerOrders(g);
  assert.deepEqual({q:u.q,r:u.r}, target);
  assert.equal(u.orders.mode, 'none');
});


test('12.16.0 path order pauses on a special tile (12.21: bounded pause, auto-resumes)', () => {
  const g=E.createGame(1216006,[]),p=E.addPlayer(g,'Discovery Captain','Scout',{});
  const u=g.fleets.find(x=>x.playerId===p.id&&x.unitDesign==='settler');
  const target=E.SF.neighbors(u.q,u.r).find(t=>g.tiles[E.SF.key(t.q,t.r)]?.t!=='hole'&&!g.fleets.some(x=>x!==u&&x.hp>0&&x.q===t.q&&x.r===t.r));
  assert.ok(target);g.tiles[E.SF.key(target.q,target.r)].special={kind:'ancient_knowledge',discovered:false};
  E.act(g,p,'unitOrder',{id:u.id,order:'path',q:target.q,r:target.r});Turn.executePlayerOrders(g);
  assert.deepEqual({q:u.q,r:u.r},target);assert.equal(u.orders.mode,'paused');assert.deepEqual(u.orders.target,target);
});

test('12.16.0 fortify takes two resolution cycles and creates stronger defense', () => {
  const g = E.createGame(1216005, []), p = E.addPlayer(g, 'Defense Captain', 'Vanguard', {});
  const u = g.fleets.find(x => x.playerId === p.id && x.hp > 0);
  E.act(g, p, 'unitOrder', { id:u.id, order:'fortify' });
  Turn.executePlayerOrders(g); assert.equal(u.fortifyProgress || u.orders.fortifyProgress, 1); assert.notEqual(u.fort, 3);
  Turn.executePlayerOrders(g); assert.equal(u.fort, 3); assert.equal(u.orders.fortified, true);
});

test('12.16.0 shared TV map suppresses labels at overview scale and uses player territory colors', () => {
  const tv = read('public/tv.js');
  assert.match(tv, /minEff: 9/); assert.match(tv, /function lmFlush/); // 12.16.1: overview suppression is now zoom-aware and collision-checked (the fixed size>=42 gate hid every label on a real TV)
  assert.match(tv, /owner\.name\.toUpperCase\(\)/);
  assert.match(tv, /territoryColor\(t\.o\)/);
  assert.match(read('public/art.js'), /'#00B7E8'.*'#E69F00'.*'#009E73'/s, 'player palette in art module');
  assert.match(tv, /ART\.PCOL_STD/);
});
