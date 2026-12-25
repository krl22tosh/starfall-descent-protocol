'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const Campaign = require('../campaign');
const Battle = require('../battle');
const Turn = require('../turn');


function foundTestCapital(g, p) {
  const existing=g.colonies.find(c=>c.ownerPid===p.id);
  if(existing)return existing;
  const settler=g.fleets.find(f=>f.owner==='terran'&&f.playerId===p.id&&f.unitDesign==='settler'&&f.hp>0);
  if(!settler)return null;
  const hint=E.publicState(g).players.find(x=>x.id===p.id)?.settlementHint;
  let site=hint&&g.tiles[E.SF.key(hint.q,hint.r)];
  if(!site||g.colonies.some(c=>E.SF.dist(c,site)<2))site=Object.values(g.tiles).filter(t=>t.t==='system'&&!g.colonies.some(c=>c.q===t.q&&c.r===t.r)&&!g.colonies.some(c=>E.SF.dist(c,t)<2)&&!g.strongholds.some(s=>s.q===t.q&&s.r===t.r)).sort((a,b)=>E.SF.dist(settler,a)-E.SF.dist(settler,b))[0];
  if(!site)return null;
  const city={id:'fixture-'+p.id,name:site.sys?.n||'Test Capital',q:site.q,r:site.r,kind:site.sys?.k||'rocky',pop:2,hp:80,maxHp:80,buildings:['shipyard'],wonders:[],growth:0,capital:true,founder:p.name,ownerPid:p.id,specialty:'balanced',specialtyChangedTurn:0,queue:[]};
  g.colonies.push(city);g.fleets=g.fleets.filter(f=>f.id!==settler.id);p.activeFleetId=p.fleetId;E.computeTerritory(g);E.computeVisible(g);return city;
}

function satisfyMetric(g, metric, amount) {
  if (metric === 'explored') for (let i = 0; i < amount; i++) g.explored[`test-${i}`] = 1;
  else if (metric === 'colonies') for (let i = 0; i < amount; i++) g.colonies.push({ id: `test-${i}`, ownerPid: g.players[0]?.id || 'test-player' });
  else if (metric === 'kills') g.stats.kills += amount;
  else if (metric === 'techs') g.players[0].techs = ['ion','beam','shield','xeno','warp','nano','fab','range','slip'].slice(0, amount);
  else if (metric === 'tradeRoutes') for (let i = 0; i < amount; i++) g.tradeRoutes.push({ id: `r${i}`, a: 'a', b: 'b' });
  else if (metric === 'anomalies') g.players[0].anoms += amount;
  else if (metric === 'builds') g.players[0].builds += amount;
}

test('new campaigns receive a shared dynamic operation', () => {
  const g = E.createGame(424242, [{ name: 'Astra', class: 'Vanguard' }]);
  assert.ok(g.campaign);
  assert.equal(g.campaign.active.status, 'active');
  assert.ok(g.campaign.active.target > 0);
  assert.equal(E.publicState(g).campaign.active.title, g.campaign.active.title);
});

test('2.7.6-style saves migrate without replacing existing galaxy/player data', () => {
  const g = E.createGame(31337, [{ name: 'Nova', class: 'Scout' }]);
  const originalSeed = g.seed, originalPlayer = g.players[0].id, originalCredits = g.empire.credits;
  const old = JSON.parse(JSON.stringify(g)); delete old.campaign; delete old.battle;
  old.players[0].techs = ['ion']; old.empire.techs = [];
  E.upgrade(old);
  assert.equal(old.seed, originalSeed);
  assert.equal(old.players[0].id, originalPlayer);
  assert.equal(old.empire.credits, originalCredits);
  assert.ok(old.empire.techs.includes('ion'), 'existing captain research migrates to civilization unlocks');
  assert.ok(old.campaign.active);
});

test('campaign operation progress completes and pays rewards', () => {
  const g = E.createGame(98765, [{ name: 'Sol', class: 'Technician' }]);
  const m = g.campaign.active;
  satisfyMetric(g, m.metric, m.start + m.target);
  const credits = g.empire.credits;
  assert.ok(Campaign.tick(g));
  assert.equal(g.campaign.active.status, 'complete');
  assert.ok(g.empire.credits >= credits);
  assert.equal(g.campaign.legacy.operations, 1);
});

test('tactical encounter is shared and server-resolved', () => {
  const g = E.createGame(112233, [{ name: 'Vega', class: 'Vanguard' }]);
  const p = g.players[0], lead = E.fleetOf(g, p), enemy = g.fleets.find(f => f.owner === 'choir');
  enemy.q = lead.q + 1; enemy.r = lead.r;
  const b = Battle.start(g, p.id, lead.id);
  assert.equal(b.status, 'active');
  const target = b.units.find(u => u.side === 'hostile');
  const result = Battle.command(g, p.id, { type: 'attack', targetId: target.id });
  assert.ok(result.round >= 1);
  assert.ok(Battle.publicBattle(result).units.length >= 2);
});

test('multi-captain tactical round waits for every participating captain', () => {
  const g = E.createGame(223344, [
    { name: 'Orion', class: 'Vanguard' },
    { name: 'Lyra', class: 'Medic' }
  ]);
  const p1 = g.players[0], p2 = g.players[1], f1 = E.fleetOf(g, p1), f2 = E.fleetOf(g, p2); p1.civ.diplomacyAP=8;p2.civ.diplomacyAP=8;
  E.act(g,p1,'playerDiplomacy',{target:p2.id,stance:'propose'}); E.act(g,p2,'playerDiplomacy',{target:p1.id,stance:'accept'});
  f2.q = f1.q; f2.r = f1.r + 1;
  const enemy = g.fleets.find(f => f.owner === 'choir'); enemy.q = f1.q + 1; enemy.r = f1.r;
  const b = Battle.start(g, p1.id, f1.id);
  Battle.command(g, p1.id, { type: 'brace' });
  assert.equal(b.round, 1, 'round must wait for the second captain');
  Battle.command(g, p2.id, { type: 'brace' });
  assert.equal(b.round, 2, 'round resolves after both captains lock commands');
});

test('completed operation schedules a different next operation for following cycle', () => {
  const g = E.createGame(445566, [{ name: 'Echo', class: 'Scout' }]);
  const first = g.campaign.active;
  satisfyMetric(g, first.metric, first.start + first.target);
  Campaign.tick(g);
  const completedId = g.campaign.active.id;
  g.turn++;
  Campaign.advance(g);
  assert.notEqual(g.campaign.active.id, completedId);
  assert.equal(g.campaign.active.status, 'active');
});

test('tactical kills update strategic kill statistics and operation counters', () => {
  const g = E.createGame(667788, [{ name: 'Rook', class: 'Vanguard' }]);
  const p = g.players[0], lead = E.fleetOf(g, p);
  const enemies = g.fleets.filter(f => f.owner === 'choir');
  const enemy = enemies[0]; enemy.q = lead.q + 1; enemy.r = lead.r; enemy.hp = 1; enemy.shield = 0;
  enemies.slice(1).forEach((f, i) => { f.q = lead.q + 10 + i; f.r = lead.r + 10; });
  const b = Battle.start(g, p.id, lead.id); lead.atk = 200;
  const target = b.units.find(u => u.side === 'hostile'); target.hp = 1; target.shield = 0;
  Battle.command(g, p.id, { type: 'attack', targetId: target.id });
  assert.equal(g.stats.kills, 1);
  assert.equal(p.kills, 1);
  assert.equal(b.status, 'complete');
});


test('3.1 campaign director selects from expanded objective pool and tracks optional goals', () => {
  const g = E.createGame(778899, [{ name: 'Morrow', class: 'Builder' }]);
  const m = g.campaign.active;
  assert.ok(Campaign.OPS.length >= 7);
  assert.ok(m.bonus && m.bonus.metric && m.bonus.target > 0);
  satisfyMetric(g, m.bonus.metric, m.bonus.start + m.bonus.target);
  const before = { ...g.empire };
  Campaign.tick(g);
  assert.equal(m.bonus.complete, true);
  assert.ok(Object.keys(m.bonus.reward).some(k => g.empire[k] > (before[k] || 0)));
});

test('campaign chapter advances every four completed operations and exposes reputation', () => {
  const g = E.createGame(998877, [{ name: 'Sable', class: 'Merchant' }]);
  const c = Campaign.ensure(g);
  c.operationIndex = 3; c.legacy.operations = 3;
  const m = Campaign.offer(g);
  satisfyMetric(g, m.metric, m.start + m.target);
  Campaign.tick(g);
  assert.equal(c.chapter, 2);
  assert.equal(Campaign.publicCampaign(g).chapter, 2);
  assert.ok(Campaign.publicCampaign(g).reputation);
});

const Progression = require('../progression');

test('3.2 tactical battlefield exposes obstacles, cover and hazardous terrain', () => {
  const g = E.createGame(731122, [{ name: 'Aegis', class: 'Vanguard' }]);
  const p = g.players[0], lead = E.fleetOf(g, p), enemy = g.fleets.find(f => f.owner === 'choir');
  enemy.q = lead.q + 1; enemy.r = lead.r;
  const battle = Battle.start(g, p.id, lead.id);
  const view = Battle.publicBattle(battle);
  assert.ok(view.terrain.some(t => t.kind === 'rock'));
  assert.ok(view.terrain.some(t => t.kind === 'cover'));
  assert.ok(view.terrain.some(t => t.kind === 'hazard'));
});

test('3.3 specialization prerequisites, skill points, crafting and equipment persist', () => {
  const g = E.createGame(731123, [{ name: 'Forge', class: 'Technician' }]);
  const p = g.players[0]; p.skillPoints = 3;
  assert.throws(() => Progression.train(g, p.id, 'precision_fire'), /prerequisite/);
  Progression.train(g, p.id, 'weapon_tuning');
  Progression.train(g, p.id, 'precision_fire');
  assert.equal(Progression.stats(p).atk, 2);
  p.civ.resources.credits = 1000; p.civ.resources.alloys = 500; p.civ.resources.crystals = 200;
  Progression.craft(g, p.id, 'ion_lance');
  Progression.equip(g, p.id, 'ion_lance');
  assert.equal(Progression.stats(p).atk, 5);
  const publicCaptain = Progression.publicCaptain(p);
  assert.equal(publicCaptain.equipment.weapon, 'ion_lance');
  assert.equal(publicCaptain.inventory.length, 1);
});

test('4.0 saga exposes four-act finale and tracks Leviathan phase progress', () => {
  const g = E.createGame(731124, [{ name: 'Finality', class: 'Psion' }]);
  g.campaign.chapter = 4;
  g.doom.spawned = true;
  g.campaign.saga.leviathanPhase = 2;
  const saga = Campaign.publicCampaign(g).saga;
  assert.equal(saga.act, 4);
  assert.equal(saga.leviathanPhase, 2);
  assert.equal(saga.finaleUnlocked, true);
  g.doom.defeated = true;
  assert.equal(Campaign.publicCampaign(g).saga.status, 'complete');
});

test('Leviathan tactical battle advances through a persistent second phase', () => {
  const g = E.createGame(731125, [{ name: 'Eventide', class: 'Vanguard' }]);
  const p = g.players[0], lead = E.fleetOf(g, p);
  g.fleets.filter(f => f.owner !== 'terran').forEach(f => { f.q = lead.q + 20; f.r = lead.r + 20; });
  const boss = { ...g.fleets.find(f => f.owner === 'choir'), id: 'test-leviathan', owner: 'leviathan', playerId: null, name: 'Void Leviathan', q: lead.q + 1, r: lead.r, hp: 60, maxHp: 100, shield: 0, maxShield: 25, atk: 1, range: 1, move: 1 };
  g.fleets.push(boss); lead.atk = 18;
  const b = Battle.start(g, p.id, lead.id);
  const target = b.units.find(u => u.id === boss.id);
  Battle.command(g, p.id, { type: 'attack', targetId: target.id });
  assert.equal(b.bossPhase, 2);
  assert.equal(g.campaign.saga.leviathanPhase, 2);
  assert.ok(b.log.some(line => line.includes('PHASE II')));
});

test('captain tactical ability spends energy and applies its class effect', () => {
  const g = E.createGame(731126, [{ name: 'Mindfire', class: 'Psion' }]);
  const p = g.players[0], lead = E.fleetOf(g, p), enemy = g.fleets.find(f => f.owner === 'choir');
  enemy.q = lead.q + 1; enemy.r = lead.r; enemy.hp = 80; enemy.maxHp = 80;
  const b = Battle.start(g, p.id, lead.id), target = b.units.find(u => u.side === 'hostile');
  const energy = p.energy, hp = target.hp;
  Battle.command(g, p.id, { type: 'ability', targetId: target.id });
  assert.equal(p.energy, energy - 4);
  assert.ok(target.hp < hp);
});

test('10.8 tactical fleet battles are accessible from the player map and render command controls', () => {
  const fs = require('node:fs');
  const ui = fs.readFileSync(require.resolve('../public/play.js'), 'utf8');
  const branch = ui.slice(ui.indexOf('function renderBattlePanel'), ui.indexOf('function sendBattle'));
  assert.match(branch, /TACTICAL FLEET ENGAGEMENT/);
  assert.match(branch, /battleBrace/);
  assert.match(branch, /battleAttack/);
  assert.match(ui, /battle:request/);
});

test('each captain can found colonies for their own civilization', () => {
  const g = E.createGame(556677, [{ name: 'Nova', class: 'Vanguard' }]);
  const p = g.players[0], f = g.fleets.find(x => x.playerId === p.id && x.unitDesign === 'settler');
  const site = Object.values(g.tiles).find(t => t.t === 'system' && !g.colonies.some(c => c.q === t.q && c.r === t.r) && !g.strongholds.some(s => s.q === t.q && s.r === t.r) && !g.colonies.some(c => E.SF.dist(c, t) < 2));
  assert.ok(site);
  f.q = site.q; f.r = site.r; f.ap = 1; p.activeFleetId=f.id; p.ready = false;
  E.act(g, p, 'colonize');
  assert.ok(g.colonies.some(c => c.q === site.q && c.r === site.r));
});

test('cities grow beyond population five but frontier territory requires communications beacons', () => {
  const Turn = require('../turn');
  const g = E.createGame(667788, [{ name: 'Astra', class: 'Builder' }]);
  const p = g.players[0], city = foundTestCapital(g,p);
  city.pop = 5; city.growth = 5; p.civ.resources.food = 500;
  const beforeTerritory = Object.values(g.tiles).filter(t => t.own === `player:${p.id}`).length;
  Turn.produce(g);
  assert.equal(city.pop, 6, 'cities must grow beyond the old population-five cap');
  const afterGrowthTerritory = Object.values(g.tiles).filter(t => t.own === `player:${p.id}`).length;
  // 12.22: reaching population thresholds auto-advances city tier, and
  // territory expands with the tier (Karl: cities definitely expand).
  assert.ok(city.tier >= 3, 'city auto-advanced tier at population 5+');
  assert.ok(afterGrowthTerritory > beforeTerritory, 'tier expansion claims more territory');
  assert.equal(E.publicState(g).colonies.find(c=>c.id===city.id).territoryRadius, 3);
  const tender = E.makePlayerUnit(g,p,city,'beacon_tender');
  const tile = Object.values(g.tiles).find(t=>t.own===`player:${p.id}`&&!g.colonies.some(c=>c.q===t.q&&c.r===t.r)&&t.t!=='hole');
  tender.q=tile.q;tender.r=tile.r;g.fleets.filter(f=>f.owner!=='terran').forEach(f=>{f.q=tile.q+14;f.r=tile.r+12;});
  E.computeTerritory(g);E.act(g,p,'selectFleet',{id:tender.id});E.act(g,p,'plantBeacon');
  const afterBeaconTerritory=Object.values(g.tiles).filter(t=>t.own===`player:${p.id}`).length;
  assert.ok(afterBeaconTerritory>afterGrowthTerritory,'a cleared beacon expands actual territorial control');
});

test('technology is never auto-selected after a production cycle', () => {
  const Turn = require('../turn');
  const g = E.createGame(778899, [{ name: 'Lyra', class: 'Technician' }]);
  const p = g.players[0];
  assert.equal(p.researching, null);
  Turn.produce(g);
  assert.equal(p.researching, null, 'captain must explicitly choose a technology');
});

test('technology discoveries belong to the researching captain civilization only', () => {
  const g = E.createGame(889900, [
    { name: 'Nova', class: 'Technician' },
    { name: 'Orion', class: 'Vanguard' }
  ]);
  const researcher = g.players[0], rival = g.players[1];
  researcher.researching = 'ion'; researcher.research = 30; E.checkTech(g, researcher.id);
  assert.ok(researcher.techs.includes('ion'));
  assert.equal(E.hasTech(g, 'ion', rival.id), false);
  const crew = E.publicState(g).players;
  assert.equal(crew.find(p => p.id === rival.id).techTree.ion.owned, false);
});

test('captains cannot develop or trade with neutral civilizations', () => {
  const g = E.createGame(990011, [{ name:'Nova', class:'Vanguard' },{ name:'Orion', class:'Medic' }]);
  const a=g.players[0], b=g.players[1];foundTestCapital(g,a);const cityB=foundTestCapital(g,b),f=E.fleetOf(g,a);
  f.q=cityB.q;f.r=cityB.r;f.ap=2;a.ready=false;a.civ.resources.credits=1000;a.civ.resources.alloys=1000;a.civ.resources.crystals=1000;
  assert.throws(()=>E.act(g,a,'build',{b:'housing'}),/belonging to your civilization/);
  const own=g.colonies.find(c=>c.ownerPid===a.id);f.q=own.q;f.r=own.r;
  assert.throws(()=>E.act(g,a,'tradeRoute',{target:cityB.id}),/only permitted/);
});

test('alliance is optional, proposed and accepted, and only then permits trade', () => {
  const g=E.createGame(990012,[{name:'Nova',class:'Vanguard'},{name:'Orion',class:'Medic'}]);
  const a=g.players[0],b=g.players[1],ca=foundTestCapital(g,a),cb=foundTestCapital(g,b),fa=E.fleetOf(g,a);a.civ.diplomacyAP=10;b.civ.diplomacyAP=10;
  assert.equal(E.playerRelation(g,a.id,b.id).status,'neutral');
  E.act(g,a,'playerDiplomacy',{target:b.id,stance:'propose'});
  assert.equal(E.playerRelation(g,a.id,b.id).status,'proposed');
  E.act(g,b,'playerDiplomacy',{target:a.id,stance:'accept'});
  assert.equal(E.playerRelation(g,a.id,b.id).status,'allied');
  fa.q=ca.q;fa.r=ca.r;fa.ap=1;a.ready=false;
  E.act(g,a,'tradeRoute',{target:cb.id});
  assert.equal(g.tradeRoutes.length,1);
});

test('city production queues, government and civic policy persist', () => {
  const Turn=require('../turn'),g=E.createGame(990013,[{name:'Nova',class:'Builder'}]),p=g.players[0],c=foundTestCapital(g,p);
  E.act(g,p,'cityQueue',{colony:c.id,item:'lab'});
  assert.equal(c.queue[0].item,'lab');
  E.act(g,p,'civGovernment',{government:'Technocracy'});
  E.act(g,p,'civPolicy',{policy:'research'});
  assert.equal(p.civ.government,'Technocracy');assert.equal(p.civ.policy,'research');
  g.turn=2;Turn.produce(g);g.turn=3;Turn.produce(g);
  assert.ok(c.buildings.includes('lab'),'queued district should complete after production cycles');
});

test('rival civilizations colonize, research and build independently', () => {
  const Turn=require('../turn'),g=E.createGame(990014,[{name:'Nova',class:'Scout'}]);
  const before=g.colonies.filter(c=>c.ownerFaction).length;
  for(let turn=1;turn<=6;turn++){g.turn=turn;Turn.produce(g);} // 12.20: rival founding begins cycle 5 (frontier grace)
  const rivals=g.colonies.filter(c=>c.ownerFaction);
  assert.ok(rivals.length>before,'rival factions should establish additional cities');
  assert.ok(Object.values(g.factions).some(f=>f.aiCiv&&f.aiCiv.research>0));
  assert.ok(rivals.some(c=>(c.queue||[]).length||c.buildings.length>0));
});

test('player civilizations can fight tactically only after declaring war', () => {
  const g=E.createGame(990015,[{name:'Nova',class:'Vanguard'},{name:'Orion',class:'Vanguard'}]);
  const a=g.players[0],b=g.players[1],fa=E.fleetOf(g,a),fb=E.fleetOf(g,b);
  fb.q=fa.q+1;fb.r=fa.r;fb.hp=40;
  assert.throws(()=>Battle.start(g,a.id,fa.id),/No hostile fleet/);
  E.act(g,a,'playerDiplomacy',{target:b.id,stance:'war'});
  const battle=Battle.start(g,a.id,fa.id);
  assert.ok(battle.units.some(u=>u.ownerPid===b.id&&u.side==='hostile'));
});

test('late-joining captain receives an expeditionary pair instead of capturing an AI capital', () => {
  const g=E.createGame(990016,[{name:'Nova',class:'Scout'}]);
  const aiCapitals=g.colonies.filter(c=>c.ownerFaction&&c.capital).map(c=>c.id);
  const newcomer=E.addPlayer(g,'Orion','Builder');
  const home=g.colonies.find(c=>c.ownerPid===newcomer.id&&c.capital);
  assert.equal(home,undefined,'late captains also arrive with no city');
  assert.ok(g.fleets.some(f=>f.playerId===newcomer.id&&f.id===newcomer.fleetId));
  assert.ok(g.fleets.some(f=>f.playerId===newcomer.id&&f.unitDesign==='settler'));
  assert.ok(aiCapitals.every(id=>g.colonies.find(c=>c.id===id)?.ownerFaction),'AI capital ownership must remain intact');
});

test('strategic deposits require the matching industrial district to generate supply-chain bonuses', () => {
  const Turn=require('../turn'),g=E.createGame(990017,[{name:'Nova',class:'Builder'}]),p=g.players[0],c=foundTestCapital(g,p);
  c.buildings.push('refinery');p.civ.stockpiles.titanium=1;
  const before=p.civ.resources.alloys;Turn.produce(g);
  assert.ok(p.civ.resources.alloys>=before+4,'refinery converts titanium stockpile into alloy production');
  assert.equal(p.civ.stockpiles.titanium,0);
});

test('trade lanes suspend immediately when the alliance is broken', () => {
  const g=E.createGame(990018,[{name:'Nova',class:'Merchant'},{name:'Orion',class:'Scout'}]);
  const a=g.players[0],b=g.players[1],ca=foundTestCapital(g,a),cb=foundTestCapital(g,b),fa=E.fleetOf(g,a);a.civ.diplomacyAP=10;b.civ.diplomacyAP=10;
  E.act(g,a,'playerDiplomacy',{target:b.id,stance:'propose'});E.act(g,b,'playerDiplomacy',{target:a.id,stance:'accept'});
  fa.q=ca.q;fa.r=ca.r;fa.ap=1;a.ready=false;E.act(g,a,'tradeRoute',{target:cb.id});
  assert.equal(E.publicState(g).tradeRoutes[0].active,true);
  E.act(g,a,'playerDiplomacy',{target:b.id,stance:'war'});
  assert.equal(E.publicState(g).tradeRoutes[0].active,false);
});

test('phone UI exposes compact no-scroll research and city selectors', () => {
  const fs=require('node:fs'),css=fs.readFileSync(require.resolve('../public/play.css'),'utf8'),ui=fs.readFileSync(require.resolve('../public/play.js'),'utf8'),html=fs.readFileSync(require.resolve('../public/play.html'),'utf8');
  assert.match(css,/#joinScreen[\s\S]*overflow:hidden/);
  assert.match(css,/quick-tech-select/);
  assert.match(ui,/id=\"quickTechChoice\"/);
  assert.match(ui,/id=\"cityFocusChoice\"/);assert.match(html,/id=\"empireSubnav\"/);
});

test('each captain has an independent resource treasury', () => {
  const g=E.createGame(990019,[{name:'Nova',class:'Builder'},{name:'Orion',class:'Scout'}]);
  const a=g.players[0],b=g.players[1],before=b.civ.resources.credits;
  a.civ.resources.credits-=125;
  assert.equal(b.civ.resources.credits,before);
  assert.notEqual(a.civ.resources,b.civ.resources);
});

test('civilization supremacy, not Descent research alone, is the game victory', () => {
  const Turn=require('../turn'),g=E.createGame(990020,[{name:'Nova',class:'Technician'}]),p=g.players[0];foundTestCapital(g,p);
  p.techs.push('descent');for(let turn=1;turn<=6;turn++){g.turn=turn;Turn.produce(g);}g.turn=25; // 12.20: rivals found from cycle 5Turn.checkEnd(g);
  assert.equal(g.phase,'play','researching Descent is a milestone, not an alternate victory');
  const keys=Object.keys(g.tiles).slice(0,180);keys.forEach(k=>{g.tiles[k].own=`player:${p.id}`;});
  Turn.checkEnd(g);
  assert.equal(g.phase,'play','12.23: supremacy is gated until the Leviathan falls');
  g.doom.defeated=true;Turn.checkEnd(g);
  assert.equal(g.phase,'victory');assert.equal(g.victory.type,'supremacy');
});

test('save migration preserves rival civilization city ownership on every restart', () => {
  const g=E.createGame(990021,[{name:'Nova',class:'Scout'}]);const Turn=require('../turn');g.turn=5;Turn.produce(g); // 12.20 frontier grace: rivals found from cycle 5
  const ai=g.colonies.find(c=>c.ownerFaction==='choir');assert.ok(ai);
  const id=ai.id;E.upgrade(g);
  const still=g.colonies.find(c=>c.id===id);
  assert.equal(still.ownerFaction,'choir');assert.equal(still.ownerPid,undefined);
});

test('legacy shared discoveries migrate forward but new saves keep research independent', () => {
  const g=E.createGame(990022,[{name:'Nova',class:'Technician'},{name:'Orion',class:'Scout'}]);
  g.players.forEach(p=>{p.civ=null;p.techs=[];});g.empire.techs=['ion','beam'];E.upgrade(g);
  assert.ok(g.players.every(p=>p.techs.includes('ion')&&p.techs.includes('beam')));
  const fresh=E.createGame(990023,[{name:'A',class:'Technician'},{name:'B',class:'Scout'}]);
  fresh.players[0].techs.push('ion');E.upgrade(fresh);
  assert.equal(fresh.players[1].techs.includes('ion'),false);
});

test('war permits colonization of a rival-held border system', () => {
  const g=E.createGame(990024,[{name:'Nova',class:'Settler'},{name:'Orion',class:'Scout'}]);
  const a=g.players[0],b=g.players[1],f=g.fleets.find(x=>x.playerId===a.id&&x.unitDesign==='settler');E.act(g,a,'playerDiplomacy',{target:b.id,stance:'war'});
  const site=Object.values(g.tiles).find(t=>t.t==='system'&&!g.colonies.some(c=>c.q===t.q&&c.r===t.r)&&!g.strongholds.some(s=>s.q===t.q&&s.r===t.r));
  assert.ok(site);site.own=`player:${b.id}`;f.q=site.q;f.r=site.r;f.ap=1;a.activeFleetId=f.id;a.ready=false;
  E.act(g,a,'colonize',{});
  assert.ok(g.colonies.some(c=>c.ownerPid===a.id&&c.q===site.q&&c.r===site.r));
});

test('5.0 civilization eras advance only when technology, cities, population and territory qualify', () => {
  const g = E.createGame(550001, [{ name: 'Astra', class: 'Builder' }]);
  const p = g.players[0];
  assert.equal(E.civilizationEra(g, p.id).id, 'frontier');
  p.techs = ['ion', 'beam', 'shield'];
  const home = foundTestCapital(g,p);
  for (let i = 0; i < 1; i++) g.colonies.push({ ...home, id: `age-city-${i}`, name: `Age City ${i}`, q: home.q + 4 + i, r: home.r + 2, capital: false, pop: 4, buildings: [], queue: [] });
  Object.values(g.tiles).slice(0, 12).forEach(t => { t.own = `player:${p.id}`; });
  assert.equal(E.civilizationEra(g, p.id).id, 'industrial');
  p.techs.push('xeno', 'fab', 'warp');
  for (let i = 1; i < 4; i++) g.colonies.push({ ...home, id: `age-city-${i}`, name: `Age City ${i}`, q: home.q + 4 + i, r: home.r + 3, capital: false, pop: 4, buildings: [], queue: [] });
  Object.values(g.tiles).slice(0, 24).forEach(t => { t.own = `player:${p.id}`; });
  assert.equal(E.civilizationEra(g, p.id).id, 'stellar');
});

test('5.0 civilization edicts spend influence, apply for a limited duration and appear on the phone state', () => {
  const g = E.createGame(550002, [{ name: 'Nova', class: 'Technician' }]);
  const p = g.players[0]; p.civ.resources.influence = 50; g.turn = 2;
  E.act(g, p, 'civEdict', { edict: 'research_consortium' });
  assert.equal(p.civ.resources.influence, 32);
  assert.equal(p.civ.edict.id, 'research_consortium');
  const pub = E.publicState(g).players[0].civ.edict;
  assert.equal(pub.name, 'Research Consortium');
  assert.equal(pub.expires, 4);
  assert.throws(() => E.act(g, p, 'civEdict', { edict: 'industrial_drive' }), /already active/);
});

test('5.0 city specialization and advanced districts alter civilization production', () => {
  const g = E.createGame(550003, [{ name: 'Forge', class: 'Builder' }]);
  const p = g.players[0], city = foundTestCapital(g,p);
  p.civ.resources.influence = 30;
  E.act(g, p, 'citySpecialize', { colony: city.id, specialty: 'industrial' });
  assert.equal(city.specialty, 'industrial');
  assert.equal(p.civ.resources.influence, 22);
  assert.throws(() => E.act(g, p, 'citySpecialize', { colony: city.id, specialty: 'science' }), /already changed/);
  assert.ok(E.BUILD.academy && E.BUILD.biosphere && E.BUILD.tradeHub && E.BUILD.orbitalWorks && E.BUILD.shieldDome);
  assert.equal(E.publicState(g).colonies.find(c => c.id === city.id).specialty, 'industrial');
});


test('5.0 advanced city districts and specialization increase real per-cycle output', () => {
  const g = E.createGame(550004, [{ name: 'Industria', class: 'Builder' }]);
  const p = g.players[0], city = foundTestCapital(g,p);
  city.buildings.push('academy', 'biosphere', 'tradeHub', 'orbitalWorks', 'shieldDome');
  city.specialty = 'science';
  const before = { ...p.civ.resources };
  Turn.produce(g);
  assert.ok(p.researchIncome >= 7, 'an Academy yields research (12.16.0 removed the passive science-specialty bonus, so the building itself is the source)');
  assert.ok(p.civ.resources.alloys > before.alloys, 'orbital works should produce alloys');
  assert.ok(p.civ.resources.credits > before.credits, 'trade hub should produce credits');
  assert.ok(p.civ.resources.food > before.food - 5, 'biosphere should offset city food consumption');
});


test('5.0 player UI exposes civilization era, edicts and city specialization without adding page scrolling', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(require('node:path').join(__dirname, '../public/play.html'), 'utf8');
  const js = fs.readFileSync(require('node:path').join(__dirname, '../public/play.js'), 'utf8');
  const css = fs.readFileSync(require('node:path').join(__dirname, '../public/play.css'), 'utf8');
  assert.match(js, /data-issue-edict|issueEdict/);
  assert.match(js, /citySpecialize/);
  assert.match(js, /AGE ADVANCEMENT/);
  assert.match(js, /DISTRICT FOCUS/);
  assert.match(css, /height:100dvh/);
  assert.match(css, /#tabs\{overflow:hidden/);
  assert.match(html, /id="tab-empire"/);
});


test('6.4 galaxy expands to a four-times-larger map with a dense frontier', () => {
  const g=E.createGame(551101,[{name:'Pioneer',class:'Vanguard'}]);
  assert.equal(E.SF.W,120); assert.equal(E.SF.H,72); assert.equal(Object.keys(g.tiles).length,8640);
  assert.ok(Object.values(g.tiles).filter(t=>t.t==='system').length>=650);
  assert.ok(g.beaconPos.q>10 && g.beaconPos.r>8,'the signal is placed deeper in the expanded galaxy');
});

test('5.1 cities can queue and commission multiple unit classes from production', () => {
  const Turn=require('../turn');
  const g=E.createGame(551102,[{name:'Foundry',class:'Builder'}]);
  const p=g.players[0], city=foundTestCapital(g,p);
  const initial=g.fleets.filter(f=>f.playerId===p.id).length;
  E.act(g,p,'cityQueue',{colony:city.id,item:'unit:scout'});
  assert.equal(city.queue[0].kind,'unit');
  city.queue[0].progress=city.queue[0].required;
  Turn.produce(g);
  assert.equal(g.fleets.filter(f=>f.playerId===p.id).length,initial+1);
  assert.ok(g.fleets.some(f=>f.playerId===p.id&&f.unitDesign==='scout'));
});

test('5.1 advanced units remain locked until their technology is researched', () => {
  const g=E.createGame(551103,[{name:'Researcher',class:'Technician'}]);
  const p=g.players[0], city=foundTestCapital(g,p);
  assert.throws(()=>E.act(g,p,'cityQueue',{colony:city.id,item:'unit:mechs'}),/Requires/);
  p.techs.push('exosuits');
  E.act(g,p,'cityQueue',{colony:city.id,item:'unit:mechs'});
  assert.equal(city.queue[0].item,'mechs');
});

test('5.1 Settlers are separate units, can be selected and consumed to found cities', () => {
  const g=E.createGame(551104,[{name:'SettlerTest',class:'Vanguard'}]);
  const p=g.players[0], settler=g.fleets.find(f=>f.playerId===p.id&&f.unitDesign==='settler');
  assert.ok(settler); assert.notEqual(settler.id,p.fleetId);
  E.act(g,p,'selectFleet',{id:settler.id});
  assert.equal(E.fleetOf(g,p).id,settler.id);
  const site=Object.values(g.tiles).find(t=>t.t==='system'&&!g.colonies.some(c=>c.q===t.q&&c.r===t.r)&&!g.strongholds.some(s=>s.q===t.q&&s.r===t.r)&&!g.colonies.some(c=>E.SF.dist(c,t)<2));
  settler.q=site.q;settler.r=site.r;settler.ap=1;p.ready=false;
  E.act(g,p,'colonize');
  assert.ok(g.colonies.some(c=>c.ownerPid===p.id&&c.q===site.q&&c.r===site.r));
  assert.ok(!g.fleets.some(f=>f.id===settler.id),'settler is consumed when founding');
  assert.equal(E.fleetOf(g,p).id,p.fleetId,'captain fleet becomes active again');
});


test('6.4 legacy save migration preserves the existing colony and expands outer sectors without duplicating the opening convoy', () => {
  const g=E.createGame(551105,[{name:'LegacyMap',class:'Scout'}]);
  const oldBeacon={...g.beaconPos};
  const oldTiles={...g.tiles};
  // Simulate a saved 5.0-era 34x20 map by trimming only the newly-added outer rows/columns.
  for(const [k,tile] of Object.entries(g.tiles)) if(!E.SF.inMap(tile.q,tile.r) || (tile.r>=20 || tile.q+Math.floor(tile.r/2)>=34)) delete g.tiles[k];
  const originalHome=foundTestCapital(g,g.players[0]);
  g.fleets=g.fleets.filter(f=>f.unitDesign!=='settler');
  E.upgrade(g);
  assert.ok(g.tiles[`${originalHome.q},${originalHome.r}`]);
  assert.ok(g.tiles['0,30'] || Object.keys(g.tiles).length>=2000);
  assert.equal(g.colonies.find(c=>c.ownerPid===g.players[0].id).id,originalHome.id);
  assert.ok(g.fleets.some(f=>f.playerId===g.players[0].id&&f.id===g.players[0].fleetId),'legacy captain flagship is preserved');
  assert.ok(!g.fleets.some(f=>f.playerId===g.players[0].id&&f.unitDesign==='settler'),'colonized legacy saves are not given a duplicate opening convoy');
  assert.ok(g.tiles[`${oldBeacon.q},${oldBeacon.r}`].t==='beacon');
});


test('5.1 produced units move independently and can be selected without replacing the captain ship', () => {
  const g=E.createGame(551106,[{name:'Commander',class:'Vanguard'}]);
  const p=g.players[0], scout=E.makePlayerUnit(g,p,foundTestCapital(g,p),'scout');
  const captainId=p.fleetId;
  E.act(g,p,'selectFleet',{id:scout.id});
  const start={q:scout.q,r:scout.r};
  const step=E.SF.neighbors(start.q,start.r).find(t=>E.SF.inMap(t.q,t.r)&&g.tiles[E.SF.key(t.q,t.r)].t!=='hole');
  assert.ok(step);
  E.act(g,p,'move',step);
  assert.deepEqual({q:scout.q,r:scout.r},step);
  assert.equal(E.fleetOf(g,p).id,scout.id);
  assert.equal(p.fleetId,captainId,'the original captain ship remains in the fleet');
});

test('5.1 compact unit selection and production controls remain in the viewport UI', () => {
  const fs=require('node:fs'), ui=fs.readFileSync(require.resolve('../public/play.js'),'utf8'), css=fs.readFileSync(require.resolve('../public/play.css'),'utf8');
  assert.match(ui,/cityQueueItem/); assert.match(ui,/unit-roster/); assert.match(ui,/unitPickButton/);
  assert.match(css,/#colonies>\.unit-roster\{grid-column:1\/\-1/);
  assert.match(css,/overflow:hidden/);
});


test('5.1 rival civilizations commission independent fleets as they expand', () => {
  const Turn=require('../turn');
  const g=E.createGame(551107,[{name:'Observer',class:'Scout'}]);
  const before={choir:g.fleets.filter(f=>f.owner==='choir'&&f.unitDesign!=='settler').length,syndicate:g.fleets.filter(f=>f.owner==='syndicate'&&f.unitDesign!=='settler').length,helix:g.fleets.filter(f=>f.owner==='helix'&&f.unitDesign!=='settler').length};
  for(let turn=1;turn<=20;turn++){g.turn=turn;Turn.produce(g);}
  assert.ok(g.fleets.filter(f=>f.owner==='choir'&&f.unitDesign!=='settler').length>before.choir);
  assert.ok(g.fleets.filter(f=>f.owner==='syndicate'&&f.unitDesign!=='settler').length>before.syndicate);
  assert.ok(g.fleets.filter(f=>f.owner==='helix'&&f.unitDesign!=='settler').length>before.helix);
});

test('5.2 Commander Cruisers have persistent XP and upgradeable abilities', () => {
  const g = E.createGame(852001, [{ name: 'Admiral', class: 'Vanguard' }]);
  const p = g.players[0], home = foundTestCapital(g,p);
  const flagship = E.fleetOf(g, p);
  assert.ok(flagship.commander, 'the starting flagship is a commander vessel');
  p.techs.push('command'); home.buildings.push('academy');
  p.civ.resources.credits = 2000; p.civ.resources.alloys = 900; p.civ.resources.crystals = 400; p.civ.resources.influence = 100;
  E.act(g, p, 'cityQueue', { colony: home.id, item: 'unit:command_vessel' });
  assert.equal(home.queue.at(-1).item, 'command_vessel');
  const second = E.makePlayerUnit(g, p, home, 'command_vessel');
  second.commander.points = 1;
  E.act(g, p, 'selectFleet', { id: second.id });
  const before = second.atk;
  E.act(g, p, 'commanderUpgrade', { fleet: second.id, skill: 'tactics' });
  assert.equal(second.commander.skills.tactics, 1);
  assert.equal(second.atk, before + 2);
  E.makePlayerUnit(g, p, home, 'command_vessel');
  E.act(g, p, 'cityQueue', { colony: home.id, item: 'unit:command_vessel' });
  assert.equal(home.queue.at(-1).item, 'command_vessel', 'additional commander vessels are not capped at three');
});

test('8.0 extractors and supply lines are built on owned hexes and generate resources automatically', () => {
  const g=E.createGame(852002,[{name:'Prospector',class:'Builder'}]);const p=g.players[0],home=foundTestCapital(g,p),fleet=E.fleetOf(g,p);
  const tile=Object.values(g.tiles).find(t=>t.own===`player:${p.id}`&&!g.colonies.some(c=>c.q===t.q&&c.r===t.r)&&t.t!=='hole');assert.ok(tile);
  tile.t='asteroid';tile.res='titanium';tile.resStock=36;fleet.q=tile.q;fleet.r=tile.r;fleet.ap=2;
  E.act(g,p,'buildStructure',{structure:'extractor',q:tile.q,r:tile.r});assert.equal(tile.structure.id,'extractor');
  const before=p.civ.stockpiles.titanium||0;Turn.produce(g);assert.equal(p.civ.stockpiles.titanium,before+1);assert.equal(tile.resStock,35);
  assert.throws(()=>E.act(g,p,'buildMine'),/retired/);
});

test('5.2 beacon tenders extend territorial control and cannot deploy near uncleared hostiles', () => {
  const g = E.createGame(852003, [{ name: 'Pathfinder', class: 'Scout' }]);
  const p = g.players[0], home = foundTestCapital(g,p);
  const tender = E.makePlayerUnit(g, p, home, 'beacon_tender');
  const tile = Object.values(g.tiles).find(t => t.own === `player:${p.id}` && !g.colonies.some(c => c.q === t.q && c.r === t.r) && t.t !== 'hole');
  assert.ok(tile); tender.q = tile.q; tender.r = tile.r;
  g.fleets.filter(f => f.owner !== 'terran').forEach(f => { f.q = tile.q + 15; f.r = tile.r + 10; });
  E.computeTerritory(g); E.act(g, p, 'selectFleet', { id: tender.id });
  E.act(g, p, 'plantBeacon');
  assert.equal(g.beacons.length, 1);
  assert.ok(Object.values(g.tiles).some(t => t.own === `player:${p.id}` && E.SF.dist(t, tile) === 2), 'beacon coverage claims surrounding frontier tiles');
  const second = E.makePlayerUnit(g, p, home, 'beacon_tender');
  const enemy = g.fleets.find(f => f.owner === 'choir'); enemy.q = second.q + 1; enemy.r = second.r;
  E.act(g, p, 'selectFleet', { id: second.id });
  assert.throws(() => E.act(g, p, 'plantBeacon'), /Clear all hostile forces/);
});

test('5.2 defense engineers construct persistent armed frontier installations', () => {
  const g = E.createGame(852004, [{ name: 'Warden', class: 'Technician' }]);
  const p = g.players[0], home = foundTestCapital(g,p);
  const engineer = E.makePlayerUnit(g, p, home, 'defense_engineer');
  const tile = Object.values(g.tiles).find(t => t.own === `player:${p.id}` && !g.colonies.some(c => c.q === t.q && c.r === t.r) && t.t !== 'hole');
  engineer.q = tile.q; engineer.r = tile.r; E.act(g, p, 'selectFleet', { id: engineer.id }); E.act(g, p, 'buildDefense');
  assert.equal(tile.defense.ownerPid, p.id);
  assert.equal(tile.defense.range, 2);
});

test('5.2 frontier explorers earn discovery rewards and recurring world events can awaken hostile stations', () => {
  const g = E.createGame(852005, [{ name: 'Surveyor', class: 'Scout' }]);
  const p = g.players[0], home = foundTestCapital(g,p);
  const explorer = E.makePlayerUnit(g, p, home, 'explorer'); explorer.q = home.q + 7; explorer.r = home.r + 3;
  E.act(g, p, 'selectFleet', { id: explorer.id }); E.act(g, p, 'survey');
  assert.equal(p.exploration.surveys, 1);
  assert.ok(p.exploration.discoveries >= 0);
  const before = g.strongholds.length;
  Turn.runEvent(g, { kind: 'station_awakened', text: 'A dormant station wakes.' });
  assert.ok(g.strongholds.length > before, 'the event director can create a new hostile station');
  const state = E.publicState(g);
  assert.ok(state.commanderSkills.tactics);
  assert.ok(!state.unitRoster.miner && state.unitRoster.explorer && state.unitRoster.defense_engineer && state.unitRoster.beacon_tender);assert.ok(state.builds.extractor&&state.builds.heavyTurret&&state.builds.shieldGenerator);
});

test('5.2 browser and TV interfaces expose commander progression and frontier infrastructure controls', () => {
  const fs = require('node:fs');
  const playerUI = fs.readFileSync(require.resolve('../public/play.js'), 'utf8');
  const tvUI = fs.readFileSync(require.resolve('../public/tv.js'), 'utf8');
  assert.match(playerUI, /FRONTIER SURVEY/);
  assert.match(playerUI, /AUTOMATED RESOURCE NETWORK/);
  assert.match(playerUI, /BUILD DEFENSE PLATFORM/);
  assert.match(playerUI, /PLANT COMMUNICATIONS BEACON/);
  assert.match(playerUI, /commanderUpgrade/);
  assert.match(playerUI, /command_vessel/);
  assert.match(tvUI, /S\.beacons/);assert.match(playerUI,/STARFALL ACADEMY/);assert.match(playerUI,/DIPLOMATIC ACTION RESERVE/);assert.match(tvUI,/GALACTIC DISCOVERY/);
});

test('5.2 save migration initializes beacon networks and restores the original flagship commander', () => {
  const g = E.createGame(852006, [{ name: 'Archivist', class: 'Technician' }]);
  const p = g.players[0], flagship = g.fleets.find(f => f.id === p.fleetId);
  delete g.beacons; delete g.discoveryClaims; delete flagship.commander;
  E.upgrade(g);
  assert.deepEqual(g.beacons, []);
  assert.deepEqual(g.discoveryClaims, {});
  assert.ok(flagship.commander);
  assert.equal(flagship.commander.level, 1);
});

test('5.3 player bridge and TV strategic pulse expose live command intelligence', () => {
  const fs = require('node:fs');
  const phone = fs.readFileSync(require('node:path').join(__dirname, '../public/play.html'), 'utf8');
  const phoneJs = fs.readFileSync(require('node:path').join(__dirname, '../public/play.js'), 'utf8');
  const phoneCss = fs.readFileSync(require('node:path').join(__dirname, '../public/play.css'), 'utf8');
  const tv = fs.readFileSync(require('node:path').join(__dirname, '../public/index.html'), 'utf8');
  const tvJs = fs.readFileSync(require('node:path').join(__dirname, '../public/tv.js'), 'utf8');
  const tvCss = fs.readFileSync(require('node:path').join(__dirname, '../public/tv.css'), 'utf8');
  assert.match(phone, /id="bridgeBrief"/);
  assert.match(phone, /BRIDGE/);
  assert.match(phoneJs, /function renderBridgeBrief/);
  assert.match(phoneJs, /NEXT FIELD OPPORTUNITY/);
  assert.match(phoneCss, /\.brief-grid/);
  /* 12.34.0 Phase 6: side column removed; pulse lives in view deck */
  assert.doesNotMatch(tv, /id="strategicPulse"/);
  assert.match(tvJs, /GALACTIC SITUATION/);
  assert.match(tvJs, /NON-PLAYER FLEETS/);
});

test('5.4 rotating galactic contracts can be claimed, progress, pay rewards and track optional objectives', () => {
  const Galactic = require('../galactic');
  const g = E.createGame(954001, [{ name: 'Contractor', class: 'Scout' }]);
  const p = g.players[0], board = Galactic.ensure(g).board;
  assert.equal(board.length, 3);
  const offer = board.find(x => x.id === 'survey_frontier') || board[0];
  const c = Galactic.accept(g, p, offer.offerId);
  assert.ok(c.title);
  assert.throws(() => Galactic.accept(g, p, offer.offerId), /already have an active contract/);
  p.galacticStats[c.metric] = c.target;
  p.galacticStats[c.optional.metric] = c.optional.target;
  const before = p.civ.resources.credits;
  Galactic.tick(g, { log:E.log, fx:E.fx, gainXp:E.gainXp, makeUnit:E.makeUnit, makeStronghold:E.makeStronghold, dist:E.SF.dist, key:E.SF.key, neighbors:E.SF.neighbors, explore:E.explore, civilizationScore:E.civilizationScore });
  assert.equal(p.contract.complete, true);
  assert.equal(p.contract.optionalComplete, true);
  assert.ok(p.civ.resources.credits >= before);
  assert.equal(E.publicState(g).galacticByPlayer[p.id].contract.complete, true);
});

test('5.4 archaeological expeditions advance through multiple stages and unlock rare ship blueprints', () => {
  const g = E.createGame(954002, [{ name: 'Archivist', class: 'Scout' }]);
  const p = g.players[0], home = foundTestCapital(g,p);
  const explorer = E.makePlayerUnit(g, p, home, 'explorer');
  const tile = g.tiles[E.SF.key(explorer.q, explorer.r)]; tile.a = 1; tile.ak = 'wreck';
  E.act(g, p, 'selectFleet', { id: explorer.id });
  E.act(g, p, 'startExpedition');
  assert.equal(g.galactic.expeditions[0].status, 'active');
  const api = { log:E.log, fx:E.fx, gainXp:E.gainXp, makeUnit:E.makeUnit, makeStronghold:E.makeStronghold, dist:E.SF.dist, key:E.SF.key, neighbors:E.SF.neighbors, explore:E.explore, civilizationScore:E.civilizationScore };
  for (let i=0;i<3;i++) { g.turn++; GalacticTick(g, api); }
  assert.equal(g.galactic.expeditions[0].status, 'complete');
  assert.ok(p.unlocks.includes('ancient_interceptor'));
  assert.equal(p.galacticStats.salvage, 1);
  function GalacticTick(game, context) { require('../galactic').tick(game, context); }
});

test('5.4 supply convoys are independently commissioned and automatically deliver relief', () => {
  const g = E.createGame(954003, [{ name: 'Quartermaster', class: 'Technician' }]);
  const p = g.players[0], home = foundTestCapital(g,p);
  const spot = E.SF.neighbors(home.q,home.r).find(t => g.tiles[E.SF.key(t.q,t.r)] && !g.colonies.some(c=>c.q===t.q&&c.r===t.r));
  const dest = { id:'relief-destination', name:'Far Haven', q:spot.q, r:spot.r, ownerPid:p.id, pop:2, buildings:[], hp:60, maxHp:60 };
  g.colonies.push(dest);
  const flagship = E.fleetOf(g,p); flagship.q=home.q;flagship.r=home.r;
  E.act(g,p,'launchConvoy',{destination:dest.id});
  const convoy=g.fleets.find(f=>f.convoy&&f.playerId===p.id);
  assert.ok(convoy);
  assert.equal(g.galactic.convoys[0].status,'enroute');
  const api={log:E.log,fx:E.fx,gainXp:E.gainXp,makeUnit:E.makeUnit,makeStronghold:E.makeStronghold,dist:E.SF.dist,key:E.SF.key,neighbors:E.SF.neighbors,explore:E.explore,civilizationScore:E.civilizationScore};
  for(let i=0;i<5&&g.galactic.convoys[0].status==='enroute';i++){g.turn++;require('../galactic').tick(g,api);}
  assert.equal(g.galactic.convoys[0].status,'delivered');
  assert.equal(p.galacticStats.convoys,1);
});

test('5.4 commander biographies retain personality, commendations and battle scars', () => {
  const g = E.createGame(954004, [{ name: 'Veteran', class: 'Vanguard' }]);
  const p = g.players[0], f = g.fleets.find(x => x.id === p.fleetId);
  assert.ok(f.commander.personality);
  E.downFleet(g,f);
  assert.ok(f.commander.scars.length);
  const state=E.publicState(g);
  assert.ok(state.fleets.find(x=>x.id===f.id).commander.scars.length);
});

test('5.4 player Intel and TV operations ticker expose contracts, expeditions, convoys and director pressure', () => {
  const fs=require('node:fs'),phone=fs.readFileSync(require('node:path').join(__dirname,'../public/play.html'),'utf8'),js=fs.readFileSync(require('node:path').join(__dirname,'../public/play.js'),'utf8'),tv=fs.readFileSync(require('node:path').join(__dirname,'../public/index.html'),'utf8'),tvjs=fs.readFileSync(require('node:path').join(__dirname,'../public/tv.js'),'utf8');
  assert.match(phone,/id="galacticIntel"/);assert.match(js,/AVAILABLE CONTRACTS/);assert.match(js,/START EXPEDITION/);assert.match(js,/SUPPLY CONVOY DESTINATION/);assert.doesNotMatch(tv,/id="galacticTicker"/);assert.match(tvjs,/LIVE GALACTIC OPERATIONS/);assert.match(tvjs,/DIRECTOR PRESSURE/); /* 12.34.0: ticker -> view deck */
});

test('5.4 rival civilizations compete for rotating contracts and win strategic rewards', () => {
  const Galactic=require('../galactic'),g=E.createGame(954005,[{name:'Challenger',class:'Scout'}]);
  const x=Galactic.ensure(g);x.lastBoardTurn=g.turn;const offer=x.board[0];offer.claimedBy='ai:syndicate';offer.aiFaction='syndicate';offer.aiProgress=0;offer.aiComplete=false;
  assert.throws(()=>Galactic.accept(g,g.players[0],offer.offerId),/already claimed/);
  const api={log:E.log,fx:E.fx,gainXp:E.gainXp,makeUnit:E.makeUnit,makeStronghold:E.makeStronghold,dist:E.SF.dist,key:E.SF.key,neighbors:E.SF.neighbors,explore:E.explore,civilizationScore:E.civilizationScore};
  g.turn++;Galactic.tick(g,api);g.turn++;Galactic.tick(g,api);
  assert.equal(offer.aiComplete,true);
  assert.ok(g.log.some(l=>/wins the contract/.test(l.text)));
});

test('5.4 refugee distress calls create visible noncombatant convoys that players can rescue', () => {
  const Galactic=require('../galactic'),g=E.createGame(954006,[{name:'Rescuer',class:'Medic'}]),p=g.players[0],home=foundTestCapital(g,p),f=E.fleetOf(g,p);
  g.turn=10;const api={log:E.log,fx:E.fx,gainXp:E.gainXp,makeUnit:E.makeUnit,makeStronghold:E.makeStronghold,dist:E.SF.dist,key:E.SF.key,neighbors:E.SF.neighbors,explore:E.explore,civilizationScore:E.civilizationScore};Galactic.tick(g,api);
  const refugee=g.galactic.refugees.find(r=>!r.resolved);assert.ok(refugee);assert.ok(g.fleets.find(x=>x.id===refugee.fleetId&&x.noncombatant));
  f.q=refugee.q;f.r=refugee.r;f.ap=2;const before=home.pop;E.act(g,p,'welcomeRefugees');
  assert.equal(refugee.resolved,true);assert.equal(home.pop,before+1);assert.ok(!g.fleets.some(x=>x.id===refugee.fleetId));
});

test('5.4 legendary commander protocol unlocks a powerful signature ability at level eight', () => {
  const g=E.createGame(954007,[{name:'Admiral',class:'Vanguard'}]),p=g.players[0],home=foundTestCapital(g,p),f=E.makePlayerUnit(g,p,home,'command_vessel');
  f.commander.level=8;f.commander.points=1;const before={atk:f.atk,move:f.move,vision:f.vision};
  E.act(g,p,'commanderUpgrade',{fleet:f.id,skill:'legendary_protocol'});
  assert.equal(f.commander.skills.legendary_protocol,1);assert.equal(f.atk,before.atk+2);assert.equal(f.move,before.move+1);assert.equal(f.vision,before.vision+1);
});

test('5.4 precursor archive and interceptor blueprints remain locked until an expedition recovers them', () => {
  const g=E.createGame(954008,[{name:'Curator',class:'Technician'}]),p=g.players[0],city=foundTestCapital(g,p);
  assert.throws(()=>E.act(g,p,'cityQueue',{colony:city.id,item:'precursor_archive'}),/unique design must be recovered/);
  p.unlocks.push('precursor_archive','ancient_interceptor');p.civ.resources.credits=1000;p.civ.resources.alloys=500;p.civ.resources.crystals=200;
  E.act(g,p,'cityQueue',{colony:city.id,item:'precursor_archive'});
  E.act(g,p,'cityQueue',{colony:city.id,item:'unit:ancient_interceptor'});
  assert.equal(city.queue.length,2);
});

test('5.4 unattended hostile orbital stations complete defensive refits over time', () => {
  const Galactic=require('../galactic'),g=E.createGame(954009,[{name:'Sentinel',class:'Vanguard'}]);
  const station=E.makeStronghold(g,'syndicate','station','Blackglass Station',{q:20,r:20},100,8);g.strongholds.push(station);g.turn=10;
  const before={hp:station.maxHp,atk:station.atk};
  Galactic.tick(g,{log:E.log,fx:E.fx,gainXp:E.gainXp,makeUnit:E.makeUnit,makeStronghold:E.makeStronghold,dist:E.SF.dist,key:E.SF.key,neighbors:E.SF.neighbors,explore:E.explore,civilizationScore:E.civilizationScore});
  assert.equal(station.maxHp,before.hp+12);assert.equal(station.fort,1);assert.equal(station.atk,before.atk+1);assert.equal(station.range,2);
});


test('7.0 campaigns start turn-based with the Settler Convoy selected for the first colony', () => {
  const g = E.createGame(778899, [{ name: 'Nova', class: 'Vanguard' }]);
  const p = g.players[0], flagship = g.fleets.find(f => f.id === p.fleetId), settler = g.fleets.find(f => f.playerId === p.id && f.unitDesign === 'settler');
  assert.equal(g.rts.enabled, false);
  assert.equal(p.activeFleetId, settler.id);
  assert.equal(E.fleetOf(g, p).id, settler.id);
  assert.ok(flagship.commander, 'the flagship retains its independent commander record');
  assert.equal(E.publicState(g).rts.mode, 'turn-based');
  assert.equal(p.ready, false, 'captain starts with a planning turn available');
});

test('7.2 public map state never fog-hides an owned fleet even outside sensor visibility', () => {
  const g=E.createGame(720201,[{name:'Tracker',class:'Vanguard'}]);
  const p=g.players[0];
  const flag=g.fleets.find(f=>f.id===p.fleetId);const unit=E.makePlayerUnit(g,p,{q:flag.q,r:flag.r,name:'Test Yard'},'scout'); // campaigns open with no city; 12.15.2 one-unit-per-hex needs a real deployment hex
  unit.q=0; unit.r=0;
  g._vis=new Set();
  const state=E.publicState(g);
  assert.ok(state.fleets.some(f=>f.id===unit.id),'owned unit remains in public state even when its hex is outside current sensor visibility');
  assert.ok(state.fleets.some(f=>f.id===p.fleetId&&f.design==='captain_ship'),'the unique Captain Ship receives its dedicated hull identity');
});

test('8.0 rival civilizations start with equivalent expeditionary openings and found colonies through settlers', () => {
  const Turn=require('../turn'),g=E.createGame(880001,[{name:'Pioneer',class:'Vanguard'}]);
  assert.equal(g.colonies.length,0);assert.ok(g.strongholds.every(s=>s.dormant&&s.gal>0),'12.30: only dormant distant-galaxy strongholds at start');
  for(const fid of ['choir','syndicate','helix']){
    const units=g.fleets.filter(f=>f.owner===fid);assert.equal(units.length,2);
    assert.ok(units.some(f=>f.unitDesign==='settler'));assert.ok(units.some(f=>f.unitDesign!=='settler'));
    assert.equal(g.factions[fid].aiCiv.credits,g.players[0].civ.resources.credits);
    assert.equal(g.factions[fid].aiCiv.alloys,g.players[0].civ.resources.alloys);
  }
  g.turn=5;Turn.produce(g);assert.equal(g.colonies.filter(c=>c.ownerFaction).length,3); // 12.20 frontier grace: founding from cycle 5
  assert.ok(g.log.some(x=>/establishes its first colony/.test(x.text)));
});

test('8.0 diplomatic buildings accrue DAP and alliance offers require acceptance', () => {
  const Turn=require('../turn'),g=E.createGame(880002,[{name:'Nova',class:'Merchant'},{name:'Orion',class:'Scout'}]);
  const a=g.players[0],b=g.players[1],ca=foundTestCapital(g,a),fa=E.fleetOf(g,a),fb=E.fleetOf(g,b);
  ca.buildings.push('embassy','diplomaticQuarter');g.turn=2;Turn.produce(g);
  assert.equal(a.civ.diplomacyAP,5);assert.equal(a.civ.diplomacyIncome,5);
  fa.ap=2;fb.ap=2;b.civ.diplomacyAP=2;
  E.act(g,a,'diplomaticAction',{target:b.id,action:'alliance'});
  assert.equal(E.playerRelation(g,a.id,b.id).status,'proposed');
  E.act(g,b,'playerDiplomacy',{target:a.id,stance:'accept'});
  assert.equal(E.playerRelation(g,a.id,b.id).status,'allied');
});

test('8.0 frontier defenses, sensor networks, cloaking and counter-cloaking are available', () => {
  const g=E.createGame(880003,[{name:'Vanguard',class:'Vanguard'}]),p=g.players[0],f=g.fleets.find(x=>x.id===p.fleetId);
  for(const id of ['shieldGenerator','heavyTurret','flakBattery','antiCapital','antiCloak','bunker','commandFortress'])assert.ok(E.BUILD[id]);
  for(const id of ['sensors','gravmap','cloak','countercloak','archaeology','diplomacy'])assert.ok(E.TECHS[id]);
  p.activeFleetId=f.id;
  p.techs.push('cloak');f.ap=2;E.act(g,p,'cloakFleet');assert.equal(f.cloak,1);
  const enemy=g.fleets.find(x=>x.owner==='choir');enemy.cloak=1;enemy.q=f.q;enemy.r=f.r;p.techs.push('countercloak');E.computeVisible(g);assert.equal(enemy.cloak,0);
});

test('8.0 galactic anomaly tiles grant one-time crossing perks and open persistent mystery chains', () => {
  const g=E.createGame(880004,[{name:'Explorer',class:'Scout'}]),p=g.players[0],f=E.fleetOf(g,p);
  const tile=Object.values(g.tiles).find(t=>!t.special?.discovered&&!t.mystery&&t.t!=='hole');assert.ok(tile);
  tile.special={kind:'ancient_knowledge',discovered:false};const before=p.research;
  E.triggerSpecialTile(g,p,f,tile);assert.equal(tile.special.discovered,true);assert.equal(p.research,before+45);
  const mystery=g.mysteries[0];assert.ok(mystery&&g.tiles[E.SF.key(mystery.q,mystery.r)].mystery);
  const publicState=E.publicState(g);assert.ok(Array.isArray(publicState.discoveries));assert.ok(Array.isArray(publicState.mysteries));
});

test('8.0 hostile stations and reinforcement spawns never materialize inside player-owned territory', () => {
  const Turn=require('../turn'),g=E.createGame(880005,[{name:'Warden',class:'Builder'}]),p=g.players[0],c=foundTestCapital(g,p);
  const before=new Set(g.fleets.map(f=>f.id));Turn.runEvent(g,{kind:'station_awakened',faction:'choir',text:'A dormant station wakes.'});
  for(const s of g.strongholds.filter(x=>x.faction==='choir'))assert.notEqual(g.tiles[E.SF.key(s.q,s.r)].own,`player:${p.id}`);
  for(const f of g.fleets.filter(x=>x.owner==='choir'&&!before.has(x.id)))assert.notEqual(g.tiles[E.SF.key(f.q,f.r)].own,`player:${p.id}`);
});

test('8.0 cooperative microgames teach tactical systems through multi-step role actions', () => {
  const SG=require('../surge'),g=E.createGame(880006,[{name:'Pilot',class:'Scout'},{name:'Engineer',class:'Builder'}]);
  const s=SG.start(g,'lance',{variant:'weapons'});assert.equal(s.title,'WEAPONS CALIBRATION');assert.equal(s.need,10);assert.equal(s.challenge.choices.length,3);
  s.startAt=Date.now()-100;s.endAt=Date.now()+5000;s.status='live';
  SG.choose(g,g.players[0].id,'charge');assert.equal(s.progress,1);assert.equal(s.challenge.next,'align');
  SG.choose(g,g.players[1].id,'fire');assert.equal(s.errors,1);assert.equal(s.challenge.next,'charge');
  SG.choose(g,g.players[1].id,'charge');assert.equal(s.progress,2);
  const pub=E.publicState(g).surge;assert.equal(pub.challenge.next,'align');assert.ok(pub.challenge.prompt.includes('Rift Lance'));
  assert.ok(SG.VARIANTS.includes('reactor')&&SG.VARIANTS.includes('repair')&&SG.VARIANTS.includes('navigation'));
});

test('8.0 mystery expeditions require archaeology and can be solved over multiple successful investigations', () => {
  const g=E.createGame(880007,[{name:'Archaeologist',class:'Scientist'}]),p=g.players[0],f=E.fleetOf(g,p),m=g.mysteries[0],tile=g.tiles[E.SF.key(m.q,m.r)];
  f.q=tile.q;f.r=tile.r;E.triggerSpecialTile(g,p,f,tile);assert.equal(m.stage,1);
  f.ap=4;assert.throws(()=>E.act(g,p,'investigate'),/Precursor Archaeology/);
  p.techs.push('archaeology');f.ap=4;const original=Math.random;Math.random=()=>.999;
  try{for(let i=0;i<3;i++)E.act(g,p,'investigate');}finally{Math.random=original;}
  assert.equal(m.stage,4);assert.equal(m.completed,true);
});


test('8.0 undiscovered precursor mysteries stay hidden until a captain locates their signal', () => {
  const g=E.createGame(880008,[{name:'Surveyor',class:'Scout'}]);
  assert.equal(E.publicState(g).mysteries.length,0);
  const p=g.players[0],f=E.fleetOf(g,p),m=g.mysteries[0],tile=g.tiles[E.SF.key(m.q,m.r)];
  f.q=tile.q;f.r=tile.r;E.triggerSpecialTile(g,p,f,tile);
  assert.equal(E.publicState(g).mysteries.length,1);
  assert.equal(E.publicState(g).mysteries[0].id,m.id);
});

test('8.0 traitor mode assigns secret sabotage objectives, counter-intelligence leads and a survival victory', () => {
  const Turn=require('../turn'),g=E.createGame(880009,[{name:'One',class:'Scout'},{name:'Two',class:'Builder'},{name:'Three',class:'Scientist'}]);
  g.opts.traitor=true;E.assignTraitor(g);const spy=g.players.find(p=>p.id===g.traitor.pid),f=E.fleetOf(g,spy);g.traitor.objective='feed_choir';g.traitor.objectiveProgress=0;g.traitor.objectiveGoal=2;
  g.turn=3;f.ap=2;E.act(g,spy,'sabotage',{kind:'frenzy'});assert.equal(g.traitor.objectiveProgress,1);
  g.turn=4;f.ap=2;E.act(g,spy,'sabotage',{kind:'frenzy'});assert.equal(g.traitor.objectiveComplete,true);
  const crew=g.players.find(p=>p.id!==spy.id),cf=E.fleetOf(g,crew);crew.civ.diplomacyAP=2;cf.ap=2;g.traitor.evidence=2;
  E.act(g,crew,'investigateTraitor');assert.ok(crew.suspicions[spy.id]>=2);
  g.turn=12;Turn.checkEnd(g);assert.equal(g.phase,'victory');assert.equal(g.victory.type,'traitor');
});

test('8.0 paired wormholes physically transport a fleet and reveal the destination region', () => {
  const g=E.createGame(880010,[{name:'Wayfinder',class:'Scout'}]),p=g.players[0],f=E.fleetOf(g,p);
  Object.values(g.tiles).forEach(t=>{if(t.special?.kind==='wormhole')delete t.special;});
  const from=E.SF.ring(f.q,f.r,1).map(x=>g.tiles[E.SF.key(x.q,x.r)]).find(t=>t&&t.t!=='hole'&&!g.fleets.some(x=>x!==f&&x.q===t.q&&x.r===t.r));assert.ok(from);
  const to=Object.values(g.tiles).find(t=>t.t!=='hole'&&E.SF.dist(from,t)>20&&!g.fleets.some(x=>x.q===t.q&&x.r===t.r));assert.ok(to);
  from.special={kind:'wormhole',discovered:false};to.special={kind:'wormhole',discovered:false};f.mp=20;
  E.act(g,p,'move',{q:from.q,r:from.r});assert.deepEqual({q:f.q,r:f.r},{q:to.q,r:to.r});assert.equal(to.special.discovered,true);
});

test('8.0 sensor research reveals contacts in stages and counter-stealth detects cloaked fleets', () => {
  const g=E.createGame(880011,[{name:'Sensor Chief',class:'Scout'}]),p=g.players[0],f=E.fleetOf(g,p),enemy=g.fleets.find(x=>x.owner==='choir');
  const n=E.SF.ring(f.q,f.r,1).find(x=>g.tiles[E.SF.key(x.q,x.r)]?.t!=='hole');assert.ok(n);enemy.q=n.q;enemy.r=n.r;enemy.cloak=0;E.computeVisible(g);
  let contact=E.publicState(g).fleets.find(x=>x.id===enemy.id);assert.equal(contact.owner,'unknown');assert.equal(contact.contactLevel,1);
  p.techs.push('sensors');contact=E.publicState(g).fleets.find(x=>x.id===enemy.id);assert.equal(contact.owner,'choir');assert.equal(contact.contactLevel,2);assert.equal(contact.type,'unknown');
  p.techs.push('gravmap');contact=E.publicState(g).fleets.find(x=>x.id===enemy.id);assert.equal(contact.type,enemy.type);assert.equal(contact.contactLevel,3);
  enemy.cloak=1;p.techs=p.techs.filter(x=>x!=='countercloak');E.computeVisible(g);assert.equal(E.publicState(g).fleets.some(x=>x.id===enemy.id),false);
  p.techs.push('countercloak');E.computeVisible(g);assert.equal(enemy.cloak,0);assert.equal(E.publicState(g).fleets.some(x=>x.id===enemy.id),true);
});
