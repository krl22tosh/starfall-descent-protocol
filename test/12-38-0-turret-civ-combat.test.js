/* 12.38.1 — turret buildings as immobile units + Civ-style combat.
   Deterministic: pure combat.js math asserted exactly; integration
   tests stub Math.random so dice are fixed (rollN uses Math.random). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const E = require('../engine');
const Combat = require('../combat');
const Turn = require('../turn');
const Advisor = require('../advisor');

function withDice(value, fn) {
  const orig = Math.random;
  Math.random = () => value;
  try { return fn(); } finally { Math.random = orig; }
}
function gameWithCity(buildings = ['defense', 'flakBattery'], owner = {}) {
  const g = E.createGame(1238101, [{ name: 'Turret Captain', class: 'Vanguard' }], {});
  const p = g.players[0];
  const flag = g.fleets.find(x => x.id === p.fleetId);
  const colony = {
    id: 'test-city', name: 'Testhold', q: flag.q + 3, r: flag.r, kind: 'rocky',
    pop: 4, tier: 2, hp: 120, maxHp: 120, buildings, buildingLevels: {},
    buildingSites: buildings.map((id, i) => ({ id, q: flag.q + 3, r: flag.r + i + 1, level: 1 })),
    wonders: [], queue: [], capital: true, turretTargeting: 'weakest', ...owner,
  };
  colony.buildingSites.forEach(site => Combat.ensureTurret(site, 1));
  g.colonies.push(colony);
  E.explore(g, colony.q, colony.r, 6, p.id);
  E.computeVisible(g);
  return { g, p, flag, colony };
}
function hostile(g, id, q, r, extra = {}) {
  const f = { id, owner: 'choir', playerId: null, name: id, type: 'raider', q, r,
    hp: 40, maxHp: 40, shield: 0, maxShield: 0, atk: 6, move: 3, vision: 3, range: 1, ev: 0, fort: 0, ...extra };
  g.fleets.push(f);
  return f;
}

test('12.38.1 version everywhere', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.38.1');
  for (const gradle of ['android/app/build.gradle', 'androidtv/app/build.gradle']) {
    assert.match(read(gradle), /versionCode 12381/);
    assert.match(read(gradle), /versionName '12\.38\.1'/);
  }
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'CHANGELOG-12.38.1.md')));
});

test('turret stats: range/atk/hp per type, level scaling, specialty', () => {
  assert.deepEqual(
    (({ range, atk, maxHp }) => ({ range, atk, maxHp }))(Combat.turretStats('defense', 1)),
    { range: 2, atk: 8, maxHp: 60 });
  assert.equal(Combat.turretStats('antiCapital', 1).range, 4);
  assert.equal(Combat.turretStats('flakBattery', 3).range, 4, '+1 range at level 3');
  assert.equal(Combat.turretStats('heavyTurret', 5).atk, Math.round(13 * 1.6));
  assert.equal(Combat.turretStats('lab', 1), null, 'non-turret buildings have no gun');
  const flak = Combat.turretStats('flakBattery', 1);
  assert.equal(Combat.turretDamageVs(flak, { maxHp: 40, ev: 0 }), 1.5, 'flak vs light');
  assert.equal(Combat.turretDamageVs(flak, { maxHp: 160, ev: 0 }), .7, 'flak vs capital');
  const anti = Combat.turretStats('antiCapital', 1);
  assert.equal(Combat.turretDamageVs(anti, { maxHp: 160 }), 1.5);
  assert.equal(Combat.turretDamageVs(anti, { maxHp: 40 }), .65);
});

test('targeting doctrines pick deterministically', () => {
  const site = { q: 0, r: 0 };
  const stats = Combat.turretStats('defense', 1);
  const weak = { id: 'a-weak', q: 2, r: 0, hp: 5, shield: 0, atk: 3, maxHp: 30 };
  const strong = { id: 'b-strong', q: 1, r: 0, hp: 50, shield: 10, atk: 20, maxHp: 90 };
  const capital = { id: 'c-cap', q: 2, r: 0, hp: 80, shield: 0, atk: 9, maxHp: 200 };
  const list = [strong, capital, weak];
  assert.equal(Combat.pickTurretTarget(list, site, stats, 'weakest').id, 'a-weak');
  assert.equal(Combat.pickTurretTarget(list, site, stats, 'strongest').id, 'b-strong');
  assert.equal(Combat.pickTurretTarget(list, site, stats, 'nearest').id, 'b-strong');
  assert.equal(Combat.pickTurretTarget(list, site, stats, 'capital').id, 'c-cap');
  /* Flak prefers its prey class before doctrine. */
  const flak = Combat.turretStats('flakBattery', 1);
  assert.equal(Combat.pickTurretTarget(list, site, flak, 'strongest').id, 'a-weak');
});

test('strength model: terrain, fortify, flanking, support, wounded', () => {
  const att = { id: 'att', owner: 'terran', playerId: 'p1', q: 0, r: 0, hp: 50, maxHp: 50, atk: 10, range: 1 };
  const tgt = { id: 'tgt', owner: 'choir', q: 1, r: 0, hp: 50, maxHp: 50, atk: 10, range: 1, fort: 0 };
  const g = { tiles: { '1,0': { q: 1, r: 0, t: 'asteroid' } }, fleets: [att, tgt], colonies: [] };
  assert.equal(Combat.defenseStrength(g, tgt, att).strength, 9 + 4, 'asteroid cover +4');
  tgt.fort = 3;
  assert.equal(Combat.defenseStrength(g, tgt, att).strength, 9 + 4 + 10, 'fortified camp +10');
  tgt.fort = 0; g.tiles['1,0'].t = 'void';
  const flanker = { id: 'fl', owner: 'terran', playerId: 'p1', q: 1, r: 1, hp: 30, maxHp: 30, atk: 8, range: 1 };
  const supporter = { id: 'sup', owner: 'terran', playerId: 'p1', q: 0, r: 1, hp: 30, maxHp: 30, atk: 2, range: 1, unitDesign: 'medic' };
  g.fleets.push(flanker, supporter);
  const atk = Combat.attackStrength(g, att, tgt);
  assert.equal(atk.flankers, 1);
  assert.equal(atk.supporters, 1);
  assert.equal(atk.strength, 10 + 2 + 2, 'flank +2, medic support +2');
  att.hp = 25;
  assert.ok(Combat.attackStrength(g, att, tgt).strength < atk.strength, 'wounded fights weaker');
});

test('melee vs ranged vs siege: classes, counter rules, city damage', () => {
  assert.equal(Combat.unitClass({ atk: 8, range: 1 }), 'melee');
  assert.equal(Combat.unitClass({ atk: 8, range: 2 }), 'ranged');
  assert.equal(Combat.unitClass({ atk: 15, range: 3, unitDesign: 'mobile_artillery' }), 'siege');
  assert.equal(Combat.unitClass({ atk: 3, range: 1, unitDesign: 'medic' }), 'support');
  assert.equal(Combat.cityDamageMultiplier({ atk: 10, range: 2 }), .75, 'ranged blunted by walls');
  assert.equal(Combat.cityDamageMultiplier({ atk: 10, range: 1 }), 1, 'melee full vs city');
  assert.equal(Combat.cityDamageMultiplier({ atk: 15, range: 3, unitDesign: 'artillery' }), 1.5, 'siege cracks cities');
  const g = { tiles: {}, fleets: [], colonies: [] };
  const ranged = { id: 'r', owner: 'terran', playerId: 'p1', q: 0, r: 0, hp: 50, maxHp: 50, atk: 12, range: 2 };
  const melee = { id: 'm', owner: 'choir', q: 2, r: 0, hp: 50, maxHp: 50, atk: 12, range: 1 };
  g.fleets = [ranged, melee];
  const preview = Combat.combatPreview(g, ranged, melee, 'fleet', {});
  assert.equal(preview.counter, null, 'melee cannot counter ranged fire from 2 hexes');
  assert.ok(preview.hitChance >= 50 && preview.expectedDamage > 0);
  melee.q = 1;
  const close = Combat.combatPreview(g, ranged, melee, 'fleet', {});
  assert.ok(close.counter, 'adjacent melee counters');
  const caught = Combat.defenseStrength(g, ranged, melee).strength;
  assert.ok(caught < Math.round(12 * .85), 'ranged caught in melee defends weakly');
});

test('city defense strength counts walls, turrets, offline guns excluded', () => {
  const { g, colony } = gameWithCity(['defense', 'bastion', 'shieldGenerator'], { ownerPid: 'someone' });
  const full = Combat.cityDefenseStrength(g, colony);
  assert.ok(full.strength > 20, `city defense ${full.strength}`);
  colony.buildingSites[0].hp = 0;
  const hurt = Combat.cityDefenseStrength(g, colony);
  assert.ok(hurt.strength < full.strength, 'offline turret drops city defense');
  assert.ok(hurt.parts.some(x => /offline/.test(x.label)));
});

test('XP thresholds, promotion options and bonuses', () => {
  assert.equal(Combat.promotionRank(0), 0);
  assert.equal(Combat.promotionRank(10), 1);
  assert.equal(Combat.promotionRank(44), 2);
  assert.equal(Combat.xpForNextRank(10), 25);
  const u = { atk: 12, range: 2, xp: 8, promotions: [] };
  const up = Combat.gainCombatXp(u, 4);
  assert.equal(up.promoted, true);
  assert.equal(u.pendingPromotion, 1);
  const opts = Combat.promotionOptions(u).map(o => o.id);
  assert.ok(opts.includes('volley') && opts.includes('marksman') && !opts.includes('shock'));
  u.promotions.push('volley', 'bulwark');
  const bonus = Combat.promotionBonuses(u);
  assert.equal(bonus.rangedAtk, 2);
  assert.equal(bonus.maxHp, 15);
});

test('every operational city turret fires; XP, kills and log recorded', () => {
  const { g, p, colony } = gameWithCity(['defense', 'flakBattery'], { ownerPid: null });
  colony.ownerPid = p.id;
  const foe = hostile(g, 'raider-1', colony.q + 1, colony.r, { hp: 12, maxHp: 30 });
  E.computeVisible(g);
  withDice(0, () => Turn.turrets(g));
  assert.ok(foe.hp < 12 || !g.fleets.includes(foe), 'turrets damaged or destroyed the raider');
  const logs = g.log.map(l => l.text).join('\n');
  assert.match(logs, /Defense Grid turret .* hits raider-1/);
  assert.ok(colony.buildingSites.every(site => (site.xp || 0) > 0), 'both guns earned XP');
});

test('rival-faction city turrets fire on player units', () => {
  const { g, p, flag, colony } = gameWithCity(['heavyTurret'], { ownerFaction: 'choir' });
  flag.q = colony.q + 1; flag.r = colony.r; flag.newCaptainShield = false;
  const before = flag.hp + flag.shield;
  withDice(0, () => Turn.turrets(g));
  assert.ok(flag.hp + flag.shield < before, 'choir turret hit the flagship');
  assert.match(g.log.map(l => l.text).join('\n'), /Heavy Defense Turret .* hits/);
});

test('offline turret does not fire and repairs in quiet cycles', () => {
  const { g, p, colony } = gameWithCity(['defense'], { ownerPid: null });
  colony.ownerPid = p.id;
  colony.buildingSites[0].hp = 0;
  const foe = hostile(g, 'raider-2', colony.q + 1, colony.r, { hp: 40 });
  withDice(0, () => Turn.turrets(g));
  assert.equal(foe.hp, 40, 'offline gun cannot fire');
  assert.equal(colony.buildingSites[0].hp, 0, 'no repair while hostile in range');
  foe.q += 6;
  withDice(0, () => Turn.turrets(g));
  assert.equal(colony.buildingSites[0].hp, 8, 'repairs +8 in a quiet cycle');
  assert.match(g.log.map(l => l.text).join('\n'), /back ONLINE/);
});

test('direct turret attack: HP pool drops, counter-strike, offline at zero', () => {
  const { g, p, flag, colony } = gameWithCity(['defense'], { ownerFaction: 'choir' });
  const site = colony.buildingSites[0];
  flag.q = site.q + 1; flag.r = site.r; flag.ap = 2; flag.newCaptainShield = false;
  E.explore(g, site.q, site.r, 3, p.id); E.computeVisible(g);
  const hpBefore = site.hp;
  withDice(.99, () => E.act(g, p, 'attack', { kind: 'turret', id: `${colony.id}:defense`, unitId: flag.id }));
  assert.ok(site.hp < hpBefore, `turret HP ${hpBefore} -> ${site.hp}`);
  assert.match(g.log.map(l => l.text).join('\n'), /Defense Grid turret/);
  site.hp = 1; flag.ap = 2;
  withDice(.99, () => E.act(g, p, 'attack', { kind: 'turret', id: `${colony.id}:defense`, unitId: flag.id }));
  assert.equal(site.hp, 0);
  assert.match(g.log.map(l => l.text).join('\n'), /OFFLINE/);
  assert.ok(flag.xp > 0, 'attacker earned combat XP');
});

test('bombarding a city chews its turret and draws a counter-strike', () => {
  const { g, p, flag, colony } = gameWithCity(['defense'], { ownerFaction: 'choir' });
  const site = colony.buildingSites[0];
  flag.q = colony.q + 1; flag.r = colony.r; flag.ap = 2; flag.newCaptainShield = false;
  E.explore(g, colony.q, colony.r, 3, p.id); E.computeVisible(g);
  const cityBefore = colony.hp, turretBefore = site.hp, flagBefore = flag.hp + flag.shield;
  withDice(.99, () => E.act(g, p, 'attack', { kind: 'colony', id: colony.id, unitId: flag.id }));
  assert.ok(colony.hp < cityBefore, 'city damaged');
  assert.ok(site.hp < turretBefore, 'walls-first: turret chewed');
  assert.ok(flag.hp + flag.shield < flagBefore, 'city counter-strike landed');
  assert.match(g.log.map(l => l.text).join('\n'), /city defense \d+/);
});

test('targeting doctrine and promotion choice are server-validated', () => {
  const { g, p, flag, colony } = gameWithCity(['defense'], { ownerPid: null });
  colony.ownerPid = p.id;
  assert.throws(() => E.act(g, p, 'setTurretTargeting', { colony: colony.id, mode: 'random' }), /weakest, strongest/);
  const r = E.act(g, p, 'setTurretTargeting', { colony: colony.id, mode: 'capital' });
  assert.equal(r.mode, 'capital');
  assert.equal(colony.turretTargeting, 'capital');
  assert.throws(() => E.act(g, p, 'choosePromotion', { unitId: flag.id, promotion: 'bulwark' }), /no promotion ready/);
  flag.xp = 10; flag.pendingPromotion = 1;
  const maxBefore = flag.maxHp;
  const chosen = E.act(g, p, 'choosePromotion', { unitId: flag.id, promotion: 'bulwark' });
  assert.equal(chosen.promotion, 'bulwark');
  assert.equal(flag.maxHp, maxBefore + 15, 'bulwark hull survives refreshFleet');
  assert.equal(flag.pendingPromotion, 0);
});

test('fortify camp persists and moving breaks it', () => {
  const { g, p, flag } = gameWithCity(['defense'], { ownerPid: null });
  E.act(g, p, 'unitOrder', { id: flag.id, order: 'fortify' });
  Turn.executePlayerOrders(g);
  Turn.executePlayerOrders(g);
  assert.equal(flag.fort, 3, 'camp complete after two cycles');
  assert.equal(flag.orders.fortified, true);
  Turn.executePlayerOrders(g);
  assert.equal(flag.fort, 3, 'camp persists while holding');
  const dest = E.SF.neighbors(flag.q, flag.r).find(h => g.tiles[`${h.q},${h.r}`] && g.tiles[`${h.q},${h.r}`].t !== 'hole'
    && !g.fleets.some(x => x.hp > 0 && x.q === h.q && x.r === h.r));
  flag.mp = 6;
  E.act(g, p, 'move', { unitId: flag.id, q: dest.q, r: dest.r });
  assert.equal(flag.fort, 0, 'moving breaks the camp');
});

test('publicState previews, turret records and advisor cards', () => {
  const { g, p, flag, colony } = gameWithCity(['defense'], { ownerFaction: 'choir' });
  flag.q = colony.q + 1; flag.r = colony.r;
  E.explore(g, colony.q, colony.r, 4, p.id); E.computeVisible(g);
  const st = E.publicState(g);
  const preview = st.combatPreviews.find(x => x.attackerId === flag.id && x.targetKind === 'colony');
  assert.ok(preview, 'server preview for bombarding the city');
  assert.ok(preview.defenseStrength > 0 && preview.verdict);
  const turretPreview = st.combatPreviews.find(x => x.targetKind === 'turret');
  assert.ok(turretPreview && turretPreview.targetId === `${colony.id}:defense`);
  const city = st.colonies.find(c => c.id === colony.id);
  assert.equal(city.turrets.length, 1);
  assert.equal(city.turrets[0].range, 2);
  assert.ok(city.defenseStrength > 0);
  /* Advisor: offline own turret + promotion ready. */
  colony.ownerFaction = null; colony.ownerPid = p.id;
  colony.buildingSites[0].hp = 0;
  flag.pendingPromotion = 1;
  const cards = Advisor.recommend(g, p).map(a => a.id);
  assert.ok(cards.includes('turret-offline'), cards.join(','));
  assert.ok(cards.includes('promotion'), cards.join(','));
  assert.equal(Advisor.BUILDING_ADVICE.defense.cost.alloys, E.BUILD.defense.alloys);
});

test('client: preview, promotion chooser, targeting doctrine, silhouettes', () => {
  const play = read('public/play.js'), tv = read('public/tv.js'), art = read('public/art.js');
  assert.match(play, /combatPreviews/, 'phone reads server previews');
  assert.match(play, /previewText/, 'preview line rendered');
  assert.match(play, /ATTACK TURRET/, 'turret directly attackable from inspector');
  assert.match(play, /choosePromotion/, 'promotion chooser wired');
  assert.match(play, /setTurretTargeting/, 'targeting doctrine wired');
  assert.match(play, /TURRET TARGETING DOCTRINE/);
  assert.match(tv, /cityBuilding\.turret/, 'TV uses server turret range/HP');
  assert.match(art, /flakBattery.*twin|twin\s*\n?\s*sky barrels/, 'flak silhouette distinct');
  assert.match(art, /antiCapital/, 'anti-capital silhouette distinct');
});
