'use strict';
/* STARFALL 12.38.0 — Civ-style combat + defensive turret buildings.
 *
 * Server-authoritative rules live here as pure, deterministic helpers so
 * engine.js (player attacks), turn.js (enemy + turret phase) and
 * advisor.js (warnings) all read the SAME numbers the preview shows.
 * No Math.random in this module: previews must match resolution inputs,
 * and tests must be exact. Dice stay in engine.strike.
 *
 * Design (Civ V/VI translated to hex space):
 *  - Every combatant has an attack STRENGTH and a defense STRENGTH.
 *    Damage scales with the strength difference, so terrain, fortify,
 *    flanking and support are visible in the preview before you commit.
 *  - Melee (range 1) vs ranged (range 2+): ranged units are weaker when
 *    caught in melee, take no counterattack from beyond the defender's
 *    range, and do reduced damage to cities unless they are siege.
 *  - Terrain defends: asteroid fields and nebulae are cover, star
 *    systems/beacons are held ground, hazards expose you.
 *  - Flanking: friendly units adjacent to the TARGET add strength.
 *    Support: friendly units adjacent to the ATTACKER (command ships,
 *    medics, tenders count double) add a smaller bonus.
 *  - Fortify is a real defense bonus that persists while holding.
 *  - Cities have a defense strength (walls/turrets/population) and
 *    their turret buildings fight as immobile units: own range, own
 *    HP pool, targeting doctrine, XP and promotions.
 *  - Units earn XP for fighting and choose promotions (hooks here,
 *    choice validated in engine.act 'choosePromotion').
 */
const SF = require('./public/shared.js');
const { dist, key } = SF;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const round1 = v => Math.round(v * 10) / 10;

/* ── Turret-type buildings: immobile units ─────────────────────────────
   range/atk/hp at level 1. Level scaling: +15% atk, +25% hp per level,
   +1 range at level 3 and 5. `vs` is a targeting/damage specialty:
   flak hunts light/fast hulls, anti-capital hunts big hulls. */
const TURRETS = {
  defense:        { range: 2, atk: 8,  hp: 60,  label: 'Defense Grid turret' },
  battery:        { range: 2, atk: 12, hp: 70,  label: 'Orbital Battery' },
  heavyTurret:    { range: 2, atk: 13, hp: 80,  label: 'Heavy Defense Turret' },
  flakBattery:    { range: 3, atk: 9,  hp: 65,  label: 'Flak Battery', vs: 'light' },
  antiCapital:    { range: 4, atk: 22, hp: 90,  label: 'Anti-Capital Cannon', vs: 'capital' },
  commandFortress:{ range: 2, atk: 12, hp: 120, label: 'Command Fortress guns' },
  antiCloak:      { range: 1, atk: 5,  hp: 50,  label: 'Counter-Cloak Scanner', revealsCloak: true },
  bunker:         { range: 1, atk: 6,  hp: 70,  label: 'Military Bunker guns' },
};
/* Walls/shields: no gun, but they raise city defense strength. */
const CITY_DEFENSE_BONUS = { bastion: 6, bunker: 4, shieldDome: 4, shieldGenerator: 6, commandFortress: 6, defense: 3 };
const TARGETING_MODES = ['weakest', 'strongest', 'nearest', 'capital'];

function turretStats(id, level = 1, xp = 0) {
  const base = TURRETS[id]; if (!base) return null;
  const lv = clamp(Math.round(Number(level) || 1), 1, 5);
  const rank = promotionRank(xp);
  return {
    id, label: base.label, level: lv, rank,
    range: base.range + (lv >= 5 ? 2 : lv >= 3 ? 1 : 0),
    atk: Math.round(base.atk * (1 + .15 * (lv - 1))) + rank,
    maxHp: Math.round(base.hp * (1 + .25 * (lv - 1))),
    vs: base.vs || null, revealsCloak: !!base.revealsCloak,
  };
}
const isTurretBuilding = id => !!TURRETS[id];

/* Ensure a building site carries turret HP/XP (old saves, new builds).
   Returns the site's live turret record or null for non-turrets. */
function ensureTurret(site, level) {
  if (!site || !TURRETS[site.id]) return null;
  const stats = turretStats(site.id, level != null ? level : site.level, site.xp || 0);
  if (!Number.isFinite(site.hp)) site.hp = stats.maxHp;
  site.maxHp = stats.maxHp;
  site.hp = clamp(site.hp, 0, stats.maxHp);
  site.xp = Math.max(0, Number(site.xp) || 0);
  site.kills = Math.max(0, Number(site.kills) || 0);
  return { ...stats, hp: site.hp, xp: site.xp, kills: site.kills, operational: site.hp > 0 };
}

/* Specialty multiplier for a turret shooting a fleet. */
function turretDamageVs(stats, target) {
  if (!stats || !target) return 1;
  const hull = Number(target.maxHp) || 0;
  if (stats.vs === 'light') return (hull <= 60 || (target.ev || 0) >= 2) ? 1.5 : .7;
  if (stats.vs === 'capital') return hull >= 100 ? 1.5 : .65;
  return 1;
}

/* Pick a turret's target from candidates (already range/hostility
   filtered by the caller). Deterministic tie-breaks: mode key, then
   distance, then id — same board, same shot, every replay. */
function pickTurretTarget(candidates, site, stats, mode = 'weakest') {
  const list = (candidates || []).filter(f => f && f.hp > 0);
  if (!list.length) return null;
  const effHp = f => (Number(f.hp) || 0) + (Number(f.shield) || 0);
  const specialty = f => turretDamageVs(stats, f);
  const keyOf = f => {
    switch (mode) {
      case 'strongest': return [-(f.atk || 0), effHp(f)];
      case 'nearest': return [dist(site, f), effHp(f)];
      case 'capital': return [-(Number(f.maxHp) || 0), effHp(f)];
      case 'weakest': default: return [effHp(f), dist(site, f)];
    }
  };
  return list.slice().sort((a, b) => {
    /* Specialty guns prefer their prey class before doctrine applies. */
    const sp = specialty(b) - specialty(a); if (sp) return sp;
    const ka = keyOf(a), kb = keyOf(b);
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i];
    return String(a.id).localeCompare(String(b.id));
  })[0];
}

/* ── Unit classes ──────────────────────────────────────────────────── */
const SIEGE_DESIGNS = new Set(['artillery', 'mobile_artillery', 'siege_mech', 'heavy_siege_tank', 'orbital_bomber', 'siege_cruiser', 'dreadnought', 'battleship']);
const SUPPORT_DESIGNS = new Set(['medic', 'xenomedics', 'field_logistics', 'fleet_tender', 'repair_tender', 'medevac_ship', 'signal_jammers', 'electronic_warfare_ship', 'electronic_warfare_vehicle']);
function unitClass(u) {
  if (!u) return 'melee';
  const design = u.unitDesign || u.design || '';
  if (SIEGE_DESIGNS.has(design)) return 'siege';
  if (SUPPORT_DESIGNS.has(design) || (u.atk || 0) <= 3) return 'support';
  return (u.range || 1) > 1 ? 'ranged' : 'melee';
}
const isRanged = u => unitClass(u) === 'ranged' || unitClass(u) === 'siege';

/* ── Terrain ───────────────────────────────────────────────────────── */
/* Defense strength granted by the hex a unit stands on. */
function terrainDefense(tile) {
  if (!tile) return { bonus: 0, label: null };
  let bonus = { asteroid: 4, nebula: 3, system: 2, beacon: 2, void: 0, hole: 0 }[tile.t] || 0;
  let label = bonus ? `${tile.t} cover +${bonus}` : null;
  if (tile.hazard) { bonus -= 2; label = `${tile.hazard} hazard -2`; }
  if (tile.defense) { bonus += 3; label = 'defense platform +3'; }
  if (tile.cityBuilding && CITY_DEFENSE_BONUS[tile.cityBuilding.buildingId]) {
    const b = CITY_DEFENSE_BONUS[tile.cityBuilding.buildingId];
    bonus += Math.ceil(b / 2); label = `city defenses +${Math.ceil(b / 2)}`;
  }
  return { bonus, label };
}

/* ── XP & promotions ───────────────────────────────────────────────── */
const XP_THRESHOLDS = [0, 10, 25, 45, 70, 100, 140];
function promotionRank(xp) {
  const x = Math.max(0, Number(xp) || 0);
  let rank = 0;
  for (let i = 1; i < XP_THRESHOLDS.length; i++) if (x >= XP_THRESHOLDS[i]) rank = i;
  return rank;
}
const xpForNextRank = xp => {
  const rank = promotionRank(xp);
  return rank + 1 < XP_THRESHOLDS.length ? XP_THRESHOLDS[rank + 1] : null;
};
/* Promotion catalogue. Effects are read by engine.refreshFleet /
   strike via promotionBonuses(); choosing is a player action, the
   pending flag is the hook. */
const PROMOTIONS = {
  shock:      { name: 'Shock Assault', classes: ['melee', 'siege'], desc: '+3 strength attacking fortified units and cities' },
  bulwark:    { name: 'Bulwark', classes: ['melee', 'ranged', 'siege', 'support'], desc: '+15 max hull, repaired on promotion' },
  flank:      { name: 'Flanking Doctrine', classes: ['melee', 'ranged'], desc: 'Flanking bonuses count double for this unit' },
  volley:     { name: 'Volley Fire', classes: ['ranged', 'siege'], desc: '+2 ranged strength' },
  marksman:   { name: 'Marksman', classes: ['ranged', 'siege'], desc: '+3 accuracy (hit chance)' },
  siegeworks: { name: 'Siegeworks', classes: ['siege', 'ranged'], desc: '+50% damage to cities and turrets' },
  medic:      { name: 'Field Repairs', classes: ['support', 'melee'], desc: 'Repairs +6 hull each cycle; adjacent allies +1 defense' },
  veteran:    { name: 'Veteran Crew', classes: ['melee', 'ranged', 'siege', 'support'], desc: '+1 attack strength' },
};
function promotionOptions(u) {
  const cls = unitClass(u), have = new Set(u.promotions || []);
  return Object.entries(PROMOTIONS)
    .filter(([id, p]) => p.classes.includes(cls) && !have.has(id))
    .map(([id, p]) => ({ id, name: p.name, desc: p.desc }));
}
function promotionBonuses(u) {
  const have = new Set((u && u.promotions) || []);
  return {
    atk: (have.has('veteran') ? 1 : 0),
    rangedAtk: have.has('volley') ? 2 : 0,
    shock: have.has('shock') ? 3 : 0,
    acc: have.has('marksman') ? 3 : 0,
    maxHp: have.has('bulwark') ? 15 : 0,
    flankMult: have.has('flank') ? 2 : 1,
    siegeMult: have.has('siegeworks') ? 1.5 : 1,
    repair: have.has('medic') ? 6 : 0,
    auraDefense: have.has('medic') ? 1 : 0,
  };
}
/* Award combat XP. Returns {rank, promoted} — promoted means a new
   promotion choice is pending (player units) or auto-applied rank
   bonus (turrets/enemies use rank directly). */
function gainCombatXp(u, amount) {
  if (!u || !(amount > 0)) return { rank: promotionRank(u && u.xp), promoted: false };
  const before = promotionRank(u.xp);
  u.xp = Math.max(0, Number(u.xp) || 0) + amount;
  const rank = promotionRank(u.xp);
  if (rank > before) u.pendingPromotion = (u.pendingPromotion || 0) + (rank - before);
  return { rank, promoted: rank > before };
}

/* ── Strength model ────────────────────────────────────────────────── */
function sameSide(a, b) {
  if (!a || !b) return false;
  if (a.owner === 'terran' && b.owner === 'terran') return a.playerId === b.playerId;
  return a.owner === b.owner;
}
/* Friendly units adjacent to a hex (flanking/support), excluding self. */
function adjacentAllies(g, unit, hex) {
  return (g.fleets || []).filter(f => f !== unit && f.hp > 0 && !f.embarkedOn
    && sameSide(unit, f) && dist(f, hex) === 1);
}

/* Attack strength of `att` striking `tgt` (fleet, colony or turret
   record with q/r). opts: {flat, mult} from abilities. */
function attackStrength(g, att, tgt, opts = {}) {
  const parts = [];
  let str = Number(att.atk) || 0;
  parts.push({ label: 'base attack', value: str });
  const promo = promotionBonuses(att);
  if (promo.atk) { str += promo.atk; parts.push({ label: 'promotions', value: promo.atk }); }
  if (isRanged(att) && promo.rangedAtk) { str += promo.rangedAtk; parts.push({ label: 'volley fire', value: promo.rangedAtk }); }
  if (opts.flat) { str += opts.flat; parts.push({ label: 'ability', value: opts.flat }); }
  /* Wounded units fight weaker (Civ health scaling, gentler). */
  const hpFrac = att.maxHp ? clamp((Number(att.hp) || 0) / att.maxHp, 0, 1) : 1;
  if (hpFrac < 1) {
    const penalty = -Math.round(str * .3 * (1 - hpFrac));
    if (penalty) { str += penalty; parts.push({ label: 'damaged', value: penalty }); }
  }
  /* Flanking: allies adjacent to the target. */
  const flankers = adjacentAllies(g, att, tgt).filter(f => (f.atk || 0) > 0 && unitClass(f) !== 'support');
  if (flankers.length) {
    const bonus = Math.min(6, flankers.length * 2) * promo.flankMult;
    str += bonus; parts.push({ label: `flanking ×${flankers.length}`, value: bonus });
  }
  /* Support: allies adjacent to the attacker; support-class and
     command ships count double. Cap +4. */
  const supporters = adjacentAllies(g, att, att);
  if (supporters.length) {
    let bonus = 0;
    for (const s of supporters) bonus += (unitClass(s) === 'support' || s.design === 'commander_ship') ? 2 : 1;
    bonus = Math.min(4, bonus);
    str += bonus; parts.push({ label: `support ×${supporters.length}`, value: bonus });
  }
  if (promo.shock && ((tgt.fort || 0) > 0 || tgt.buildings || tgt.isTurret)) {
    str += promo.shock; parts.push({ label: 'shock assault', value: promo.shock });
  }
  if (opts.mult && opts.mult !== 1) { const before = str; str = Math.round(str * opts.mult); parts.push({ label: 'ability multiplier', value: str - before }); }
  return { strength: Math.max(0, Math.round(str)), parts, flankers: flankers.length, supporters: supporters.length };
}

/* Defense strength of a fleet being struck. */
function defenseStrength(g, tgt, att) {
  const parts = [];
  const cls = unitClass(tgt);
  /* Ranged units caught in melee defend at reduced strength. */
  const meleeContact = att ? dist(att, tgt) <= 1 : true;
  let str = Math.round((Number(tgt.atk) || 0) * (cls === 'ranged' && meleeContact ? .6 : .85));
  parts.push({ label: cls === 'ranged' && meleeContact ? 'ranged caught in melee' : 'base defense', value: str });
  const tile = g.tiles && g.tiles[key(tgt.q, tgt.r)];
  const terrain = terrainDefense(tile);
  if (terrain.bonus) { str += terrain.bonus; parts.push({ label: terrain.label, value: terrain.bonus }); }
  if (tgt.fort >= 3) { str += 10; parts.push({ label: 'fortified camp', value: 10 }); }
  else if (tgt.fort >= 1) { str += 4; parts.push({ label: 'fortified', value: 4 }); }
  /* Own city ground: colony hex or its district hexes defend you. */
  const home = (g.colonies || []).find(c => dist(c, tgt) <= 1
    && ((tgt.owner === 'terran' && c.ownerPid === tgt.playerId) || (tgt.owner !== 'terran' && c.ownerFaction === tgt.owner)));
  if (home) {
    const bonus = Math.min(8, 2 + Math.round(cityDefenseStrength(g, home).strength / 6));
    str += bonus; parts.push({ label: `${home.name} defenses`, value: bonus });
  }
  const allies = adjacentAllies(g, tgt, tgt);
  if (allies.length) {
    let bonus = Math.min(3, allies.length);
    bonus += allies.some(a => promotionBonuses(a).auraDefense) ? 1 : 0;
    str += bonus; parts.push({ label: `support ×${allies.length}`, value: bonus });
  }
  const hpFrac = tgt.maxHp ? clamp((Number(tgt.hp) || 0) / tgt.maxHp, 0, 1) : 1;
  if (hpFrac < 1) {
    const penalty = -Math.round(str * .3 * (1 - hpFrac));
    if (penalty) { str += penalty; parts.push({ label: 'damaged', value: penalty }); }
  }
  return { strength: Math.max(0, Math.round(str)), parts };
}

/* City defense strength: what an attacker must overcome, and the
   basis for the city counter-strike. Turrets contribute their guns. */
function cityDefenseStrength(g, colony) {
  const parts = [];
  let str = 8 + (Number(colony.pop) || 1) + (Math.max(1, Number(colony.tier) || 1) - 1) * 2 + (colony.capital ? 4 : 0);
  parts.push({ label: 'city garrison', value: str });
  for (const id of colony.buildings || []) {
    const lv = Math.max(1, Number(colony.buildingLevels?.[id]) || 1);
    if (TURRETS[id]) {
      const site = (colony.buildingSites || []).find(s => s.id === id);
      const stats = turretStats(id, lv, site && site.xp);
      const operational = !site || site.hp == null || site.hp > 0;
      const disabled = colony.disabledBuildings && colony.disabledBuildings[id] >= g.turn;
      if (operational && !disabled) {
        const bonus = Math.round(stats.atk / 2);
        str += bonus; parts.push({ label: stats.label, value: bonus });
      } else parts.push({ label: `${stats.label} (offline)`, value: 0 });
    } else if (CITY_DEFENSE_BONUS[id]) {
      const bonus = CITY_DEFENSE_BONUS[id] + (lv - 1) * 2;
      str += bonus; parts.push({ label: id, value: bonus });
    }
  }
  const hpFrac = colony.maxHp ? clamp((Number(colony.hp) || 0) / colony.maxHp, 0, 1) : 1;
  if (hpFrac < 1) {
    const penalty = -Math.round(str * .3 * (1 - hpFrac));
    if (penalty) { str += penalty; parts.push({ label: 'city damaged', value: penalty }); }
  }
  return { strength: Math.max(0, Math.round(str)), parts };
}

/* Operational turrets of a colony, as unit-like records. */
function colonyTurrets(g, colony) {
  const out = [];
  for (const id of colony.buildings || []) {
    if (!TURRETS[id]) continue;
    const lv = Math.max(1, Number(colony.buildingLevels?.[id]) || 1);
    colony.buildingSites = colony.buildingSites || [];
    let site = colony.buildingSites.find(s => s.id === id);
    if (!site) { /* persist the pool: rival/legacy cities may lack sites */
      site = { id, q: colony.q, r: colony.r, level: lv };
      colony.buildingSites.push(site);
    }
    const rec = ensureTurret(site, lv);
    const disabled = !!(colony.disabledBuildings && colony.disabledBuildings[id] >= g.turn);
    out.push({
      ...rec, site, colonyId: colony.id, colonyName: colony.name,
      q: site.q, r: site.r, isTurret: true,
      ownerPid: colony.ownerPid || null, ownerFaction: colony.ownerFaction || null,
      disabled, operational: rec.operational && !disabled,
      targeting: colony.turretTargeting || 'weakest',
    });
  }
  return out;
}

/* Damage multiplier from the strength difference. Equal strength =
   ×1 (legacy damage), ±10 strength ≈ ±30%, clamped so previews stay
   honest and one-shots stay rare. */
const strengthMultiplier = (attStr, defStr) => clamp(1 + (attStr - defStr) * .03, .6, 1.55);

/* Civ city rule: ranged fire is blunted by walls, siege is not. */
function cityDamageMultiplier(att) {
  const cls = unitClass(att);
  if (cls === 'siege') return 1.5 * promotionBonuses(att).siegeMult;
  if (cls === 'ranged') return .75 * promotionBonuses(att).siegeMult;
  return 1;
}

/* ── Preview: exactly what the phone shows before ATTACK ─────────────
   targetKind: 'fleet' | 'colony' | 'stronghold' | 'turret'.
   Returns strength both ways, hit chance, expected/range damage,
   counterattack expectation and a plain-language verdict. */
function combatPreview(g, att, tgt, targetKind = 'fleet', opts = {}) {
  const atk = attackStrength(g, att, tgt, opts);
  const def = targetKind === 'colony' ? cityDefenseStrength(g, tgt)
    : targetKind === 'turret' ? { strength: Math.round((tgt.atk || 0) * .8) + 4, parts: [{ label: 'turret armor', value: Math.round((tgt.atk || 0) * .8) + 4 }] }
    : defenseStrength(g, tgt, att);
  const mult = strengthMultiplier(atk.strength, def.strength)
    * (targetKind === 'colony' || targetKind === 'turret' ? cityDamageMultiplier(att) : 1);
  const agi = opts.agi || 0;
  const need = 8 + (tgt.ev || 0) - agi - (opts.acc || 0) - promotionBonuses(att).acc;
  const hitChance = clamp((21 - need) / 20, .05, .95);
  const critChance = clamp((21 - Math.max(need, 20)) / 20, 0, .1);
  const baseDmg = (Number(att.atk) || 0) + 3.5 + (opts.flat || 0);
  const expectedDamage = Math.round(baseDmg * mult * hitChance * 10) / 10;
  const damageRange = [Math.max(1, Math.round(((Number(att.atk) || 0) + 1) * mult)), Math.round(((Number(att.atk) || 0) + 6) * mult * 1.5)];
  /* Counterattack: melee defenders always answer adjacent attacks;
     ranged defenders answer only inside their own range; cities
     answer with their strongest operational turret at half strength. */
  const d = dist(att, tgt);
  let counter = null;
  if (targetKind === 'colony') {
    const guns = colonyTurrets(g, tgt).filter(t => t.operational && d <= t.range)
      .sort((a, b) => b.atk - a.atk);
    if (guns.length) counter = { by: guns[0].label, expectedDamage: Math.round(guns[0].atk * .5 * turretDamageVs(guns[0], att) * 10) / 10, kind: 'turret' };
  } else if (targetKind === 'fleet' || targetKind === 'stronghold') {
    const tgtRange = tgt.range || 1;
    if (d <= tgtRange && (tgt.atk || 0) > 0) {
      const backStr = attackStrength(g, tgt, att).strength;
      const myDef = defenseStrength(g, att, tgt).strength;
      const backMult = strengthMultiplier(backStr, myDef);
      counter = { by: tgt.name || tgt.type || 'Defender', expectedDamage: Math.round(((tgt.atk || 0) * .5 + 2.5) * backMult * 10) / 10, kind: unitClass(tgt) };
    }
  }
  const targetPool = (Number(tgt.hp) || 0) + (Number(tgt.shield) || 0);
  const diff = atk.strength - def.strength;
  const verdict = expectedDamage >= targetPool && targetPool > 0 ? 'KILLING BLOW LIKELY'
    : diff >= 8 ? 'DECISIVE ADVANTAGE' : diff >= 3 ? 'FAVORED' : diff >= -2 ? 'EVEN FIGHT'
    : diff >= -7 ? 'RISKY' : 'SUICIDAL — REPOSITION';
  return {
    attackerId: att.id, targetId: targetKind === 'turret' && tgt.colonyId ? `${tgt.colonyId}:${tgt.id}` : tgt.id,
    targetKind, attackerClass: unitClass(att), defenderClass: targetKind === 'fleet' ? unitClass(tgt) : targetKind,
    distance: d, range: att.range || 1, inRange: d <= (att.range || 1),
    attackStrength: atk.strength, defenseStrength: def.strength,
    attackParts: atk.parts, defenseParts: def.parts,
    flankers: atk.flankers, supporters: atk.supporters,
    hitChance: Math.round(hitChance * 100), critChance: Math.round(critChance * 100),
    expectedDamage, damageRange, counter, verdict,
    killLikely: targetPool > 0 && expectedDamage >= targetPool,
  };
}

module.exports = {
  TURRETS, CITY_DEFENSE_BONUS, TARGETING_MODES, PROMOTIONS, XP_THRESHOLDS,
  turretStats, isTurretBuilding, ensureTurret, turretDamageVs, pickTurretTarget,
  unitClass, isRanged, terrainDefense, promotionRank, xpForNextRank,
  promotionOptions, promotionBonuses, gainCombatXp,
  attackStrength, defenseStrength, cityDefenseStrength, colonyTurrets,
  strengthMultiplier, cityDamageMultiplier, combatPreview, sameSide,
};
