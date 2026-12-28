'use strict';
/* STARFALL 12.10.0 — Command Directives, Momentum Streak and Salvage Caches.
 *
 * A retention layer built on three well-understood loop mechanics:
 *  1. ALWAYS-IN-REACH GOALS. Every captain holds three live directives (quick / medium / stretch) with expiry
 *     timers, so there is always a goal one or two actions away and a bigger one worth planning for.
 *  2. MOMENTUM. Cycles in which you complete at least one directive build a streak that multiplies rewards.
 *     Every fifth streak step earns a Streak Shield that forgives one quiet cycle (loss aversion, softened).
 *  3. VARIABLE REWARDS WITH PITY. Directives pay out Salvage Caches. Opening one rolls a rarity tier; pity
 *     counters guarantee a rare, epic and legendary within bounded numbers of caches so luck never feels broken.
 *
 * The module owns state on `p.dir` only. It is deterministic for a given game seed, never throws on malformed
 * state, and takes engine helpers by injection to avoid circular imports.
 */

const SLOT_TIERS = [0, 1, 2];
const TIER_NAME = ['QUICK', 'MEDIUM', 'STRETCH'];
const EXPIRY = [5, 8, 11];                // more room for real players to complete multi-step goals
const CACHES_FOR_TIER = [0, 1, 1];         // stretch goals no longer double the cache snowball
const MAX_STREAK_MULT_STEPS = 5;          // +10% per streak step, capped at +50%
const SHIELD_EVERY = 5, SHIELD_MAX = 2;
const PITY = { rare: 4, epic: 15, legendary: 40, unique: 80 }; // early-game baseline; intervals scale with campaign age
function pityLimits(g) { const era = Math.min(4, Math.floor(Math.max(0, num(g && g.turn)) / 20)); const factor = 1 + era * 0.25; return Object.fromEntries(Object.entries(PITY).map(([k, v]) => [k, Math.round(v * factor)])); }
const RARITY = [
  { id: 'common', w: 600 }, { id: 'rare', w: 280 }, { id: 'epic', w: 100 }, { id: 'legendary', w: 19 }, { id: 'unique', w: 1 }
];

const TEMPLATES = {
  chart: { metric: 'explored', title: 'Chart the Dark', verb: n => `Reveal ${n} new hexes of space.`, base: [8, 16, 32], scale: true },
  build: { metric: 'builds', title: 'Raise Something Great', verb: n => `Complete ${n} district${n === 1 ? '' : 's'} or wonder${n === 1 ? '' : 's'}.`, base: [1, 2, 3], needs: s => s.cities > 0 },
  tech: { metric: 'techs', title: 'Breakthrough', verb: n => `Master ${n} new technolog${n === 1 ? 'y' : 'ies'}.`, base: [1, 1, 2], needs: s => s.cities > 0 },
  found: { metric: 'founded', title: 'Plant the Flag', verb: n => `Found ${n} new ${n === 1 ? 'city' : 'cities'}.`, base: [1, 1, 2], needs: s => s.settler || (s.cities > 0 && s.cities < 5) },
  hunt: { metric: 'kills', title: 'Clear the Lanes', verb: n => `Destroy ${n} hostile fleet${n === 1 ? '' : 's'}.`, base: [1, 2, 4] },
  claim: { metric: 'territory', title: 'Stake the Claim', verb: n => `Bring ${n} more hexes under your control.`, base: [3, 6, 12], needs: s => s.cities > 0, scale: true },
  probe: { metric: 'anoms', title: 'Into the Unknown', verb: n => `Investigate ${n} anomal${n === 1 ? 'y' : 'ies'}.`, base: [1, 1, 2] }
};

/* ---------- helpers ---------- */
function hash(str) { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);

function ensure(p) {
  if (!p.dir || typeof p.dir !== 'object') p.dir = {};
  const d = p.dir;
  d.slots = Array.isArray(d.slots) ? d.slots : [null, null, null];
  while (d.slots.length < 3) d.slots.push(null);
  d.streak = num(d.streak); d.best = num(d.best); d.shields = num(d.shields); d.caches = num(d.caches);
  d.doneThisCycle = num(d.doneThisCycle); d.cycle = num(d.cycle); d.seq = num(d.seq);
  d.pity = d.pity && typeof d.pity === 'object' ? d.pity : {};
  for (const k of ['rare', 'epic', 'legendary', 'unique']) d.pity[k] = num(d.pity[k]);
  d.recent = Array.isArray(d.recent) ? d.recent.slice(-4) : [];
  d.totals = d.totals && typeof d.totals === 'object' ? d.totals : { directives: 0, caches: 0, fullSpectrum: 0, legendary: 0 };
  for (const k of ['issued', 'expired', 'rerolled', 'opened', 'common', 'rare', 'epic', 'legendary', 'unique']) d.totals[k] = num(d.totals[k]);
  d.rerollCycle = Number.isFinite(Number(d.rerollCycle)) ? Number(d.rerollCycle) : -1; d.rerollsThisCycle = num(d.rerollsThisCycle);
  d.history = Array.isArray(d.history) ? d.history.slice(-8) : [];
  return d;
}

function ownedCities(g, p) { return (g.colonies || []).filter(c => c.ownerPid === p.id); }
function snapshotState(g, p) {
  const cities = ownedCities(g, p).length;
  const settler = (g.fleets || []).some(f => f.owner === 'terran' && f.playerId === p.id && f.hp > 0 && f.unitDesign === 'settler');
  return { cities, settler };
}
function metric(g, p, name) {
  switch (name) {
    case 'explored': { const own = g.playerExplored && g.playerExplored[p.id]; return own ? Object.keys(own).length : num(p.exploration && p.exploration.directiveHexes); }
    case 'builds': return num(p.builds);
    case 'techs': return (p.techs || []).length;
    case 'founded': return num(p.founded);
    case 'kills': return num(p.kills);
    case 'territory': return num(p.civ && p.civ.territory);
    case 'anoms': return num(p.anoms);
    default: return 0;
  }
}
function scale(g) { return 1 + Math.min(2, Math.floor(num(g.turn) / 10) * 0.25); }
function streakMult(d) { return 1 + Math.min(MAX_STREAK_MULT_STEPS, d.streak) * 0.1; }

function bundle(g, rnd, picks, mult) {
  const sc = scale(g) * mult;
  const table = { credits: 120, alloys: 60, crystals: 25, food: 60, influence: 8 };
  const keys = Object.keys(table), out = {};
  const pool = keys.slice();
  for (let i = 0; i < picks && pool.length; i++) { const k = pool.splice(Math.floor(rnd() * pool.length), 1)[0]; out[k] = Math.max(1, Math.round(table[k] * sc * (0.85 + rnd() * 0.3))); }
  return out;
}
function grant(p, res) { if (!p.civ) return; for (const [k, v] of Object.entries(res)) p.civ.resources[k] = (p.civ.resources[k] || 0) + v; }

/* ---------- directive creation ---------- */
function eligible(g, p) {
  const s = snapshotState(g, p);
  return Object.keys(TEMPLATES).filter(id => !TEMPLATES[id].needs || TEMPLATES[id].needs(s));
}
function makeDirective(g, p, tier) {
  const d = ensure(p);
  const rnd = rng(hash(`${g.seed}|${p.id}|${g.turn}|${d.seq++}|${tier}`));
  const live = new Set(d.slots.filter(Boolean).map(x => x.tpl));
  let ids = eligible(g, p).filter(id => !live.has(id) && !d.recent.includes(id));
  if (!ids.length) ids = eligible(g, p).filter(id => !live.has(id));
  if (!ids.length) ids = Object.keys(TEMPLATES);
  const role = String(p.class || (p.civ && p.civ.class) || '').toLowerCase();
  const weights = role.includes('scout') ? { chart: 3, probe: 3, found: 2, claim: 1.5 } : role.includes('engineer') || role.includes('technician') ? { build: 2, tech: 2, probe: 1.5 } : role.includes('builder') ? { build: 3, found: 2, claim: 2 } : role.includes('vanguard') ? { hunt: 3, claim: 2, found: 1.5 } : {};
  const weighted = ids.flatMap(id => Array.from({ length: Math.max(1, Math.round((weights[id] || 1) * 2)) }, () => id));
  const tpl = weighted[Math.floor(rnd() * weighted.length)], T = TEMPLATES[tpl];
  let target = T.base[tier]; if (T.scale) target = Math.round(target * (1 + Math.min(1.2, num(g.turn) / 50)));
  if (role.includes('scout') && (tpl === 'chart' || tpl === 'probe')) target = Math.max(1, Math.ceil(target * 0.8));
  target = Math.max(1, target);
  d.totals.issued++;
  return {
    id: `d${d.seq}-${tpl}`, tpl, tier, title: T.title, desc: T.verb(target), metric: T.metric, target,
    base: metric(g, p, T.metric), born: g.turn, expires: g.turn + EXPIRY[tier], done: false,
    reward: bundle(g, rnd, 1 + tier, 1), caches: CACHES_FOR_TIER[tier], xp: 15 + tier * 20
  };
}
function refill(g, p) {
  const d = ensure(p);
  for (const tier of SLOT_TIERS) {
    const cur = d.slots[tier];
    if (!cur || cur.done || g.turn > cur.expires) {
      if (cur && !cur.done) { d.history.push({ title: cur.title, result: 'expired', turn: g.turn }); d.totals.expired++; }
      d.recent.push((cur || {}).tpl); d.recent = d.recent.filter(Boolean).slice(-4);
      d.slots[tier] = makeDirective(g, p, tier);
    }
  }
  d.history = d.history.slice(-8);
}

/* ---------- progress, completion ---------- */
function progressOf(g, p, dir) { return Math.max(0, metric(g, p, dir.metric) - dir.base); }

function complete(g, p, dir, H) {
  const d = ensure(p), m = streakMult(d) + Math.max(0, num(p.catchup));
  dir.done = true; dir.doneTurn = g.turn; d.doneThisCycle++; d.totals.directives++;
  const pay = {}; for (const [k, v] of Object.entries(dir.reward)) pay[k] = Math.round(v * m);
  grant(p, pay);
  const xp = Math.round(dir.xp * m); if (H && H.gainXp) H.gainXp(g, p, xp);
  d.caches += dir.caches; d.totals.caches += dir.caches;
  d.history.push({ title: dir.title, result: 'complete', turn: g.turn });
  const events = [{ kind: 'directive', title: dir.title, tier: dir.tier, reward: pay, caches: dir.caches, xp, mult: m }];
  if (H && H.log) H.log(g, `${p.name} completes the directive "${dir.title}"${dir.caches ? ` and recovers ${dir.caches} salvage cache${dir.caches === 1 ? '' : 's'}` : ''}.`, 'sys');
  if (d.slots.every(s => s && s.done)) {
    d.totals.fullSpectrum++; d.caches++; d.totals.caches++;
    const extra = Math.round(xp * 1.5); if (H && H.gainXp) H.gainXp(g, p, extra);
    events.push({ kind: 'fullSpectrum', caches: 1, xp: extra });
    if (H && H.log) H.log(g, `FULL SPECTRUM: ${p.name} cleared every directive and recovers a bonus salvage cache.`, 'sys');
  }
  if (H && H.fx) for (const e of events) H.fx(g, 'directive', { pid: p.id, name: p.name, ...e, color: p.color });
  return events;
}

/** Evaluate live progress and pay out anything newly completed. Safe to call after every action. */
function check(g, p, H) {
  if (!g || !p || !p.civ) return [];
  const d = ensure(p); if (!d.slots.some(Boolean)) refill(g, p);
  const events = [];
  for (const dir of d.slots) if (dir && !dir.done && progressOf(g, p, dir) >= dir.target) events.push(...complete(g, p, dir, H));
  return events;
}

/** Called once per resolved cycle (after g.turn advances). Updates streaks, expires, refills. */
function tick(g, H) {
  for (const p of g.players || []) {
    if (!p.civ) continue;
    const d = ensure(p); if (!d.slots.some(Boolean)) { refill(g, p); continue; }
    check(g, p, H);
    if (ownedCities(g, p).length) {   // no streak pressure before the first city exists
      if (d.doneThisCycle > 0) {
        d.streak++; d.best = Math.max(d.best, d.streak);
        if (d.streak % SHIELD_EVERY === 0 && d.shields < SHIELD_MAX) { d.shields++; if (H && H.log) H.log(g, `${p.name} earns a Streak Shield for a ${d.streak}-cycle command streak.`, 'sys'); }
      } else if (d.streak > 0) {
        if (d.shields > 0) { d.shields--; if (H && H.log) H.log(g, `${p.name}'s Streak Shield absorbs a quiet cycle. Streak held at ${d.streak}.`, 'sys'); }
        else { if (H && H.log && d.streak >= 3) H.log(g, `${p.name}'s ${d.streak}-cycle command streak has ended.`, 'sys'); d.streak = 0; }
      }
    }
    d.doneThisCycle = 0; d.cycle = g.turn;
    refill(g, p);
  }
}

/* ---------- salvage caches ---------- */
function rollRarity(d, rnd, limits = PITY) {
  let pick;
  if (d.pity.unique + 1 >= limits.unique) pick = 'unique';
  else if (d.pity.legendary + 1 >= limits.legendary) pick = 'legendary';
  else if (d.pity.epic + 1 >= limits.epic) pick = 'epic';
  else if (d.pity.rare + 1 >= limits.rare) pick = 'rare';
  else { const total = RARITY.reduce((n, r) => n + r.w, 0); let x = rnd() * total; pick = 'common'; for (const r of RARITY) { if ((x -= r.w) < 0) { pick = r.id; break; } } }
  const rank = RARITY.findIndex(r => r.id === pick);
  for (const k of ['rare', 'epic', 'legendary', 'unique']) { const kr = RARITY.findIndex(r => r.id === k); d.pity[k] = rank >= kr ? 0 : d.pity[k] + 1; }
  return pick;
}

function open(g, p, H) {
  const d = ensure(p);
  if (d.caches < 1) throw Error('You have no salvage caches to open. Complete directives to recover them.');
  d.caches--;
  const rnd = rng(hash(`${g.seed}|${p.id}|cache|${d.totals.caches}|${d.caches}|${g.turn}`));
  const limits = pityLimits(g); const rarity = rollRarity(d, rnd, limits), m = (streakMult(d) + Math.max(0, num(p.catchup))) / (1 + Math.floor(d.totals.opened / 6) * 0.15);
  d.totals.opened++; d.totals[rarity] = num(d.totals[rarity]) + 1;
  const loot = { rarity, items: [] };
  const res = bundle(g, rnd, rarity === 'common' ? 2 : rarity === 'rare' ? 3 : rarity === 'epic' ? 4 : 5, { common: 1, rare: 2, epic: 3, legendary: 5 }[rarity] * m);
  for (const k of Object.keys(res)) res[k] = Math.round(res[k]); grant(p, res); loot.items.push({ type: 'resources', res });
  if (rarity !== 'common') { const rp = Math.round((rarity === 'rare' ? 30 : rarity === 'epic' ? 70 : 140) * scale(g) * m); p.research = num(p.research) + rp; loot.items.push({ type: 'research', amount: rp }); }
  if (rarity === 'epic' || rarity === 'legendary') {
    const boosted = []; for (const c of ownedCities(g, p)) { const q = c.queue && c.queue[0]; if (q && q.progress < q.required) { q.progress = Math.min(q.required, q.progress + Math.max(1, Math.ceil(q.required * (rarity === 'legendary' ? 0.75 : 0.5)))); boosted.push(c.name); } }
    if (boosted.length) loot.items.push({ type: 'production', cities: boosted });
    if (H && H.explore && rnd() < 0.8) { const cs = ownedCities(g, p)[0]; if (cs) { const ang = Math.floor(rnd() * 6), dist = 5 + Math.floor(rnd() * 5); const dirs = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]; const q = cs.q + dirs[ang][0] * dist, r = cs.r + dirs[ang][1] * dist; const before = Object.keys(g.explored || {}).length; try { H.explore(g, q, r, 4); } catch (_) {} const gained = Object.keys(g.explored || {}).length - before; if (gained > 0) loot.items.push({ type: 'intel', hexes: gained, q, r }); } }
  }
  if (rarity === 'unique') {
    const uniqueDefs = [
      // Space superiority and fleet command
      ['aegis_prime','Aegis Prime','space',30,210,100,4,3,5],['void_revenant','Void Revenant','space',36,175,65,5,2,5],['starforged_colossus','Starforged Colossus','space',42,320,140,2,4,4],['eclipse_lancer','Eclipse Lancer','space',39,190,90,5,3,6],['solstice_carrier','Solstice Carrier','space',24,260,120,3,2,7],['rift_harbinger','Rift Harbinger','space',45,200,110,4,4,6],['nova_archon','Nova Archon','space',34,240,160,3,3,6],['gravemind_dreadnought','Gravemind Dreadnought','space',48,360,130,2,4,5],['seraphim_interdictor','Seraphim Interdictor','space',32,205,150,5,3,7],['iron_comet','Iron Comet','space',41,230,70,6,2,5],['chronos_battleship','Chronos Battleship','space',44,300,120,3,4,6],['phantom_ark','Phantom Ark','space',20,280,180,3,1,8],
      // Reconnaissance, science and support vessels
      ['ghostlight_scout','Ghostlight Scout','space',18,120,90,7,2,9],['oracle_of_ashes','Oracle of Ashes','space',22,155,130,5,2,10],['wayfarer_zero','Wayfarer Zero','space',16,145,100,8,1,10],['deepwake_seeker','Deepwake Seeker','space',25,175,115,6,3,9],['luminous_tender','Luminous Tender','space',14,220,160,4,1,7],['quantum_cartographer','Quantum Cartographer','space',19,160,140,6,2,11],['singularity_skiff','Singularity Skiff','space',28,135,80,8,3,8],['memory_of_stars','Memory of Stars','space',21,200,170,4,2,12],
      // Ground, siege and planetary defense
      ['last_sentinel','Last Sentinel','ground',27,240,55,2,2,3],['titan_breaker','Titan Breaker','ground',43,330,35,2,3,3],['dawnwarden','Dawnwarden','ground',22,280,120,3,2,4],['worldspike_engine','Worldspike Engine','ground',46,300,40,1,4,3],['ashen_phalanx','Ashen Phalanx','ground',31,260,80,3,2,4],['storm_citadel','Storm Citadel','ground',25,380,150,1,3,4],['redoubt_prime','Redoubt Prime','ground',20,420,180,1,2,3],['sunlance_artillery','Sunlance Artillery','ground',49,190,30,1,5,4],['verdant_reclaimer','Verdant Reclaimer','ground',17,250,100,3,1,5],['riftstalker_mech','Riftstalker Mech','ground',38,225,70,4,3,5],['empyrean_guard','Empyrean Guard','ground',29,310,140,2,2,4],['ashen_warden','Ashen Warden','ground',33,290,95,3,3,4],['worldroot_colossus','Worldroot Colossus','ground',40,400,110,1,3,3]
    ].map(([id,name,domain,atk,hp,shield,move,range,vision])=>({id,name,domain,atk,hp,shield,move,range,vision}));
    p.dir.uniqueClaimed = Array.isArray(p.dir.uniqueClaimed) ? p.dir.uniqueClaimed : [];
    const available = uniqueDefs.filter(u => !p.dir.uniqueClaimed.includes(u.id));
    if (available.length) { const def = available[Math.floor(rnd() * available.length)]; p.dir.uniqueClaimed.push(def.id); const base = (g.fleets || []).find(f => f.owner === 'terran' && f.playerId === p.id && f.hp > 0); const unit = { id: `unique-${p.id}-${def.id}`, owner: 'terran', playerId: p.id, name: def.name, type: def.name, unitDesign: def.id, uniqueId: def.id, domain: def.domain, q: base ? base.q : 0, r: base ? base.r : 0, hp: def.hp, maxHp: def.hp, shield: def.shield, maxShield: def.shield, atk: def.atk, move: def.move, mp: 0, ap: 0, range: def.range, vision: def.vision, fort: 0, cloak: 0, ev: 2, unique: true }; g.fleets.push(unit); loot.items.push({ type: 'uniqueUnit', id: def.id, name: def.name, domain: def.domain }); } else { p.skillPoints = num(p.skillPoints) + 2; loot.items.push({ type: 'skillPoint', amount: 2 }); }
  }
  if (rarity === 'legendary') {
    p.skillPoints = num(p.skillPoints) + 1; loot.items.push({ type: 'skillPoint', amount: 1 });
    for (const f of (g.fleets || [])) if (f.owner === 'terran' && f.playerId === p.id && f.hp > 0) { f.hp = f.maxHp || f.hp; if (f.maxShield) f.shield = f.maxShield; }
    loot.items.push({ type: 'restoration' }); /* 12.36.2: rarity total already counted generically in open(); no second increment */
  }
  if (H && H.gainXp) H.gainXp(g, p, { common: 10, rare: 25, epic: 50, legendary: 120, unique: 250 }[rarity]);
  if (H && H.log) H.log(g, `${p.name} opens a ${rarity.toUpperCase()} salvage cache.`, 'sys');
  if (H && H.fx) H.fx(g, 'cache', { pid: p.id, name: p.name, rarity, color: p.color });
  return loot;
}

/* ---------- shared helpers for the crew, training and pacing systems ---------- */
function addCache(p, n) { const d = ensure(p); const k = Math.max(0, Math.floor(num(n))); d.caches += k; d.totals.caches += k; return k; }

/** Player choice: swap a live directive for a fresh one. The first reroll each cycle is free; extras cost influence. */
const REROLL_COST = 10;
function reroll(g, p, slot, H) {
  const d = ensure(p); const i = Math.floor(num(slot));
  if (!(i >= 0 && i < 3) || !d.slots[i]) throw Error('Choose one of your three directives to reroll.');
  if (d.slots[i].done) throw Error('That directive is already complete.');
  if (d.rerollCycle !== g.turn) { d.rerollCycle = g.turn; d.rerollsThisCycle = 0; }
  const paid = d.rerollsThisCycle > 0;
  if (paid) { if (!p.civ || num(p.civ.resources.influence) < REROLL_COST) throw Error(`A second reroll this cycle costs ${REROLL_COST} influence.`); p.civ.resources.influence -= REROLL_COST; }
  const old = d.slots[i]; d.recent = d.recent.concat(old.tpl).slice(-4);
  d.slots[i] = makeDirective(g, p, i); d.rerollsThisCycle++; d.totals.rerolled++;
  if (H && H.log) H.log(g, `${p.name} reroutes the "${old.title}" directive.`, 'sys');
  return { slot: i, paid, directive: view(g, p).list[i] };
}

/* ---------- public view ---------- */
function view(g, p) {
  const d = ensure(p); if (!d.slots.some(Boolean) && p.civ) refill(g, p);
  const list = d.slots.map((x, i) => {
    if (!x) return { tier: i, tierName: TIER_NAME[i], empty: true };
    const progress = x.done ? x.target : Math.min(x.target, progressOf(g, p, x));
    return { id: x.id, tier: x.tier, tierName: TIER_NAME[x.tier], title: x.title, desc: x.desc, target: x.target, progress, pct: Math.round(progress / x.target * 100), done: !!x.done, expiresIn: Math.max(0, x.expires - g.turn + 1), reward: x.reward, caches: x.caches, xp: x.xp };
  });
  const limits = pityLimits(g); const toNext = k => Math.max(0, limits[k] - d.pity[k]);
  return {
    list, streak: d.streak, best: d.best, shields: d.shields, multiplier: Math.round(streakMult(d) * 100) / 100,
    caches: d.caches, catchup: Math.max(0, num(p.catchup)), rerollFree: d.rerollCycle !== g.turn || d.rerollsThisCycle === 0, rerollCost: REROLL_COST, doneThisCycle: d.doneThisCycle, nextShieldAt: d.streak + (SHIELD_EVERY - d.streak % SHIELD_EVERY),
    pity: { rare: toNext('rare'), epic: toNext('epic'), legendary: toNext('legendary'), unique: toNext('unique') }, pityLimits: limits, totals: d.totals, history: d.history.slice(-5)
  };
}

module.exports = { ensure, refill, check, tick, open, view, reroll, addCache, metric, grant, bundle, scale, REROLL_COST, TEMPLATES, PITY, pityLimits, RARITY, EXPIRY, CACHES_FOR_TIER, SHIELD_EVERY, SHIELD_MAX };
