'use strict';
/* STARFALL 12.35.0 — Civ VII Phase 7: The New World (visual plan §7/§10).
 *
 * The deep void is ocean. Void Navigation is the Cartography moment:
 * before it, captains may hug the rim shoals but the true crossing is
 * closed; after it, a crossing is a multi-cycle expedition — telegraphed
 * departure banner, dotted arc on TV/phone, supply attrition in the
 * dark, a mid-void event, and a landfall banner. Nothing pops in.
 *
 * Two distant continents, neither a reskin:
 *  - The Verdant Reach (galaxy 1, nebula-drowned): the Mycelial Concord
 *    spreads by seeding network nodes and remembers ecological harm
 *    forever; Spore Corsairs board and INFECT ships (they drift toward
 *    the nebula until purged at a lab/biosphere/medevac — medical
 *    counterplay, not bigger guns); Mother of Gardens terraforms the
 *    systems she passes through and must be shepherded, not DPS-raced.
 *  - The Ashen Crown (galaxy 2, asteroid-riddled): the Forge Clans run
 *    an auction/bounty economy (mercenaries for hire, reputation is
 *    credit); Claimjumpers steal infrastructure instead of fighting
 *    fleets (patrols/garrisons/bounties are the counterplay); The Kiln
 *    eats asteroid belts and leaves alloy-rich slag systems, drawn to
 *    foundries — lure it, starve it, or kill it and eat the radiation.
 *
 * Dormant until contact (plan §10): distant factions/raiders/monsters
 * are seeded at campaign start but simulate nothing — no movement, no
 * growth, no payload beyond the fogged smudge — until a captain makes
 * landfall. Activation is a broadcast moment: banner, narration in a
 * new voice, chronicle entry, codex unlocks, advisor directives.
 *
 * Old saves: single-galaxy saves (pre-12.30, no multi universeMap) get
 * an inert {multi:false} record and are otherwise untouched. Multi-
 * galaxy saves from Phases 2–6 seed dormant content on upgrade, away
 * from explored hexes; a galaxy already explored activates at once.
 *
 * This module requires only shared hex math + chronicle; engine/turn
 * pass helpers in (log/fx/beat/...) so there is no require cycle. */
const SF = require('./public/shared');
const Chronicle = require('./chronicle');
const { key, dist } = SF;

const DEFS = {
  1: {
    gal: 1, name: 'The Verdant Reach', short: 'Verdant Reach', hue: 152,
    character: 'nebula-drowned', characterLabel: 'Nebula-drowned',
    faction: 'mycelial', raider: 'spore', monsterType: 'mother_of_gardens',
    monsterName: 'Mother of Gardens', mystery: 'Precursor Seed-Vault',
    skew: 'food/biosphere rich, alloys poor', color: '#5ee8a0',
    contactTitle: 'LANDFALL — THE VERDANT REACH',
    contactSub: 'The Mycelial Concord is listening through the nebula',
    narration: 'Landfall. The nebula here is alive, and it has been listening to your engines for a long time. The Mycelial Concord does not greet you. It grows toward you.',
    codex: [
      { id: 'mycelial-concord', title: 'The Mycelial Concord', body: 'A networked biosphere intelligence. It spreads by seeding systems with network nodes, trades food and biosphere knowledge eagerly, and remembers ecological harm permanently. War against it is attrition by regrowth — burn the nodes, not just the fleets.' },
      { id: 'spore-corsairs', title: 'Spore Corsairs', body: 'They board and infect ships rather than destroying them. An infected fleet drifts toward their nebula and sickens each cycle. Counterplay is medical: purge the spores beside a colony with a Research Lab or Planetary Biosphere, or beside a Medevac/medic unit.' },
      { id: 'mother-of-gardens', title: 'Mother of Gardens', body: 'A vast photosynthetic organism that terraforms systems she passes through into living worlds. Mostly non-hostile; catastrophic if provoked or if she blooms over your capital. Shepherd her with a scout/survey ship (SHEPHERD action, costs food) instead of shooting her.' },
      { id: 'seed-vaults', title: 'Precursor Seed-Vaults', body: 'The Reach is food- and biosphere-rich, alloy-poor. Precursor seed-vaults sleep in its systems; whoever holds them holds the Reach\u2019s future harvests.' }
    ]
  },
  2: {
    gal: 2, name: 'The Ashen Crown', short: 'Ashen Crown', hue: 32,
    character: 'asteroid-riddled', characterLabel: 'Asteroid-riddled',
    faction: 'forge', raider: 'claimjumpers', monsterType: 'kiln',
    monsterName: 'The Kiln', mystery: 'Precursor Forge-Ring',
    skew: 'alloys/crystals rich, food poor', color: '#ffb35c',
    contactTitle: 'LANDFALL — THE ASHEN CROWN',
    contactSub: 'The Forge Clans open the bidding',
    narration: 'Landfall. The Ashen Crown smells of hot iron and old contracts. The Forge Clans have already priced your arrival — everything here is for sale, including, possibly, you.',
    codex: [
      { id: 'forge-clans', title: 'The Forge Clans', body: 'Competing industrial houses. Territory by contract, diplomacy by bidding, reputation is credit. They auction mercenary fleets and materiel to whoever is winning — bid from the advisor card or your ship menu, and mind your credit rating.' },
      { id: 'claimjumpers', title: 'Claimjumpers', body: 'They do not attack fleets; they steal infrastructure — extractors, structures, supply lines — from unguarded hexes and tow it away. Counterplay: keep a warship patrolling within two hexes, garrison the hex, or post a Forge bounty and let the Clans collect.' },
      { id: 'the-kiln', title: 'The Kiln', body: 'A furnace-beast that eats asteroid belts and leaves slag systems rich in alloys. It is drawn to foundries and industrial output. Lure it onto enemy belts, starve it away from yours — or kill it for the alloy heart and the radiation storm that follows.' },
      { id: 'forge-rings', title: 'Precursor Forge-Rings', body: 'The Crown is alloy- and crystal-rich, food-poor. Precursor forge-rings circle its dead stars; the Clans will pay well for news of them.' }
    ]
  }
};
const NEW_FACTIONS = ['mycelial', 'forge', 'spore', 'claimjumpers'];
const MONSTER_TYPES = ['mother_of_gardens', 'kiln'];

/* Ship classes that cross first (Civ embark rules, plan §7): survey,
 * colony/ark and support hulls ride the void at cost 2/hex; warships
 * pay 3 — they can cross, slower and hungrier. Ground units never
 * enter deep void unembarked. */
const VOID_FAST = new Set(['settler', 'scout', 'explorer', 'survey_cruiser',
  'void_seeker', 'supply_convoy', 'fleet_tender', 'medevac_ship',
  'autonomous_constructor', 'captain_ship', 'commander_ship']);
function voidCost(f) {
  if (f.domain === 'ground' || f.unitDesign === 'settler' && f.domain === 'ground') {
    /* Settler convoys are the colony ark of the crossing — they embark
       as void-capable hulls despite the ground-unit roster slot. */
    return f.unitDesign === 'settler' ? 2 : Infinity;
  }
  const id = f.design || f.unitDesign || '';
  return VOID_FAST.has(id) || !f.design && !f.unitDesign ? 2 : 3;
}

/* Movement gate, consulted by engine.costFn for every fleet.
 * Returns a cost override for deep-void/shoal hexes, or null to use
 * normal terrain cost. hasVoidNav is resolved by the caller. */
function tileGate(g, f, t, hasVoidNav) {
  if (!t || !t.deepVoid) {
    /* New-world fleets stay on their continent; home factions stay home. */
    if (f.owner !== 'terran' && t && t.gal != null && f.gal != null && t.gal !== f.gal) return Infinity;
    /* Landfall itself is gated: without Void Navigation a captain may
       not step onto a distant continent (returning home is always
       allowed, so nobody is stranded by an upgrade). */
    if (f.owner === 'terran' && t && t.gal > 0 && !hasVoidNav) {
      const here = g.tiles[key(f.q, f.r)];
      if (!here || here.gal !== t.gal) return Infinity;
    }
    return null;
  }
  if (f.owner !== 'terran') return Infinity; /* nobody else crosses — yet */
  if (t.shoal != null) return 2; /* rim shallows: coastal hugging, pre-tech */
  if (!hasVoidNav) {
    /* The Cartography gate blocks ENTRY. A fleet already in deep void
       (upgrade, wormhole, test lane) may always move within it and
       limp home — never trapped by the gate. */
    const here = g.tiles[key(f.q, f.r)];
    return here && here.deepVoid && here.shoal == null ? voidCost(f) : Infinity;
  }
  return voidCost(f);
}

const tileOf = (g, x) => g.tiles[key(x.q, x.r)];
const galOf = (g, x) => { const t = tileOf(g, x); return t && t.gal != null ? t.gal : 0; };
const occupiedAt = (g, q, r, except) =>
  g.fleets.some(x => x !== except && x.hp > 0 && !x.embarkedOn && x.q === q && x.r === r) ||
  g.strongholds.some(s => s.q === q && s.r === r);

function makeFleet(g, H, owner, type, name, at, stats) {
  const f = {
    id: H.nid(g, 'nw'), owner, type, name, q: at.q, r: at.r,
    hp: stats.hp, maxHp: stats.hp, shield: stats.sh || 0, maxShield: stats.sh || 0,
    atk: stats.atk || 0, move: stats.mv || 2, vision: stats.vis || 3,
    range: stats.rng || 1, ev: stats.ev || 0, stun: 0,
    gal: at.gal != null ? at.gal : galOf(g, at), dormant: true, newWorld: true
  };
  g.fleets.push(f);
  return f;
}

/* Deterministic spread of seed sites inside a galaxy: systems sorted by
 * distance to centre, then strided so seeds don't clump. Never on an
 * explored or occupied hex (upgrade safety for Phase 2–6 saves). */
function seedSites(g, galId, n) {
  const gal = (g.universeMap.galaxies || []).find(x => x.id === galId);
  const centre = gal ? gal.centre : { q: 0, r: 0 };
  const pool = Object.values(g.tiles)
    .filter(t => t.gal === galId && t.t === 'system' && !g.explored[key(t.q, t.r)] &&
      !occupiedAt(g, t.q, t.r) && !g.colonies.some(c => c.q === t.q && c.r === t.r))
    .sort((a, b) => dist(a, centre) - dist(b, centre) || a.q - b.q || a.r - b.r);
  const out = [];
  if (!pool.length) return out;
  const stride = Math.max(1, Math.floor(pool.length / (n * 2)));
  for (let i = 0; i < pool.length && out.length < n; i += stride) {
    if (out.every(s => dist(s, pool[i]) >= 4)) out.push(pool[i]);
  }
  for (const t of pool) { if (out.length >= n) break; if (!out.includes(t)) out.push(t); }
  return out;
}

function ensure(g, H) {
  if (g.newWorld && g.newWorld.version === 1) return g.newWorld;
  const multi = !!(g.universeMap && g.universeMap.multi &&
    (g.universeMap.galaxies || []).some(x => x.role === 'distant'));
  g.newWorld = {
    version: 1, multi, crossings: [], codex: [], contacts: {},
    galaxies: { 1: freshGal(1), 2: freshGal(2) }
  };
  if (!multi) return g.newWorld; /* old single-galaxy save: untouched */
  /* Canonical continents (plan §10): galaxy 1 is always the Verdant
     Reach, galaxy 2 always the Ashen Crown, whatever Phase 2 rolled. */
  for (const gal of g.universeMap.galaxies) {
    const def = DEFS[gal.id];
    if (!def) continue;
    gal.name = def.name; gal.hue = def.hue;
    gal.character = def.character; gal.characterLabel = def.characterLabel;
  }
  if (H) { seedGalaxy(g, H, 1); seedGalaxy(g, H, 2); }
  /* A galaxy a captain already explored (orders/wormhole before the
     gate existed) activates immediately rather than staying dormant
     under their feet. */
  for (const galId of [1, 2]) {
    const explored = Object.keys(g.explored || {}).some(k => g.tiles[k] && g.tiles[k].gal === galId);
    if (explored && H) activate(g, H, galId, null);
  }
  return g.newWorld;
}
function freshGal(galId) {
  return {
    gal: galId, dormant: true, contacted: false, contactedTurn: null,
    ecologicalHarm: 0, credit: 50, auction: null, auctionSeq: 0,
    bounty: null, nodesSeeded: 0, lastSeedTurn: 0, lastGiftTurn: 0,
    monsterProvoked: false, monsterDead: false
  };
}

function seedGalaxy(g, H, galId) {
  const def = DEFS[galId];
  if (g.fleets.some(f => f.newWorld && f.gal === galId)) return; /* idempotent */
  const sites = seedSites(g, galId, 8);
  if (!sites.length) return;
  /* Resource skew + precursor mystery, on unexplored systems only. */
  const skewKind = galId === 1 ? 'ocean' : 'forge';
  sites.forEach((t, i) => {
    if (t.sys && i % 2 === 0) t.sys.k = skewKind;
    if (i === sites.length - 1) t.newWorldMystery = def.mystery;
  });
  /* The Phase 2 dormant stronghold becomes the faction capital. */
  let capital = g.strongholds.find(s => s.dormant && s.gal === galId);
  if (!capital) {
    capital = { id: H.nid(g, 's'), faction: 'dormant', kind: 'dormant',
      name: 'Dormant Stronghold', q: sites[0].q, r: sites[0].r,
      hp: 160, maxHp: 160, atk: 0, range: 0, gal: galId, dormant: true };
    g.strongholds.push(capital);
  }
  capital.newWorld = true;
  const at = i => sites[Math.min(i, sites.length - 1)];
  if (galId === 1) {
    makeFleet(g, H, 'mycelial', 'concord_tender', 'Concord Seed-Tender', at(1), { hp: 70, sh: 18, atk: 4, mv: 2, vis: 3 });
    makeFleet(g, H, 'mycelial', 'concord_tender', 'Concord Bloom-Tender', at(2), { hp: 70, sh: 18, atk: 4, mv: 2, vis: 3 });
    makeFleet(g, H, 'spore', 'spore_corsair', 'Spore Corsair', at(3), { hp: 52, sh: 10, atk: 6, mv: 3, vis: 3, ev: 2 });
    makeFleet(g, H, 'spore', 'spore_corsair', 'Spore Corsair', at(4), { hp: 52, sh: 10, atk: 6, mv: 3, vis: 3, ev: 2 });
    const mother = makeFleet(g, H, 'mycelial', 'mother_of_gardens', 'Mother of Gardens', at(5),
      { hp: 420, sh: 40, atk: 0, mv: 1, vis: 4, rng: 1 });
    mother.noncombatant = false; mother.monster = true;
  } else {
    makeFleet(g, H, 'forge', 'forge_mercenary', 'Forge Clan Mercenary', at(1), { hp: 76, sh: 20, atk: 11, mv: 3, vis: 3, rng: 2 });
    makeFleet(g, H, 'forge', 'forge_mercenary', 'Forge Clan Mercenary', at(2), { hp: 76, sh: 20, atk: 11, mv: 3, vis: 3, rng: 2 });
    makeFleet(g, H, 'claimjumpers', 'claimjumper', 'Claimjumper Tug', at(3), { hp: 44, sh: 8, atk: 3, mv: 3, vis: 3, ev: 2 });
    makeFleet(g, H, 'claimjumpers', 'claimjumper', 'Claimjumper Tug', at(4), { hp: 44, sh: 8, atk: 3, mv: 3, vis: 3, ev: 2 });
    const kiln = makeFleet(g, H, 'forge', 'kiln', 'The Kiln', at(5),
      { hp: 380, sh: 30, atk: 14, mv: 1, vis: 4, rng: 1 });
    kiln.monster = true;
  }
}

/* ─────────────────────── first contact / activation ─────────────────────── */
function activate(g, H, galId, player) {
  const nw = ensure(g, H), st = nw.galaxies[galId], def = DEFS[galId];
  if (!st || st.contacted) return false;
  st.contacted = true; st.dormant = false; st.contactedTurn = g.turn;
  nw.contacts[galId] = { turn: g.turn, pid: player ? player.id : null };
  const gal = (g.universeMap.galaxies || []).find(x => x.id === galId);
  if (gal) { gal.dormant = false; gal.discovered = true; }
  /* Wake the continent: capital, fleets, faction diplomacy. */
  const capital = g.strongholds.find(s => s.newWorld && s.gal === galId && s.dormant);
  if (capital) {
    capital.dormant = false; capital.faction = def.faction;
    capital.kind = 'capital';
    capital.name = galId === 1 ? 'The Listening Grove' : 'First Forge of the Crown';
    capital.hp = capital.maxHp = 220; capital.atk = 8; capital.range = 2;
  }
  g.fleets.forEach(f => { if (f.newWorld && f.gal === galId) f.dormant = false; });
  for (const fid of [def.faction, def.raider]) {
    if (g.factions[fid]) g.factions[fid].met = true;
  }
  for (const entry of def.codex) {
    if (!nw.codex.some(c => c.id === entry.id)) nw.codex.push({ ...entry, gal: galId, turn: g.turn });
  }
  H.fx(g, 'banner', { text: def.contactTitle, sub: def.contactSub, color: def.color });
  H.fx(g, 'contact', { faction: def.faction, gal: galId });
  H.beat(g, 'first-contact', def.narration, 10);
  H.log(g, `FIRST CONTACT — ${def.name}: ${def.contactSub}. Codex updated (${def.codex.length} entries); advisor directives issued.`, 'diplo');
  Chronicle.add(g, `${player ? player.name + ' makes' : 'First'} landfall in ${def.name}. ${def.contactSub}. The known universe doubles.`,
    'first-contact', { gal: galId, pid: player ? player.id : null });
  if (H.comms) H.comms(g, def.faction, galId === 1
    ? 'We felt your roots cross the dark. Grow gently here.'
    : 'New bidder on the floor. Credit checks are complimentary.');
  if (H.computeTerritory) H.computeTerritory(g);
  return true;
}

/* ─────────────────────── crossing expeditions ─────────────────────── */
function nearestRim(g, from, galId) {
  let best = null, bd = Infinity;
  for (const t of Object.values(g.tiles)) {
    if (t.gal !== galId || t.t === 'hole') continue;
    const d = dist(from, t);
    if (d < bd) { bd = d; best = t; }
  }
  return best ? { q: best.q, r: best.r } : { q: from.q, r: from.r };
}
function startCrossing(g, H, p, fleet, fromGal) {
  const nw = ensure(g, H);
  if (nw.crossings.some(c => c.fleetId === fleet.id && c.status === 'crossing')) return null;
  /* Target: the distant galaxy whose rim is nearest (or home, inbound). */
  const targets = fromGal === 0 ? [1, 2] : [0];
  let toGal = targets[0], dest = null, bd = Infinity;
  for (const galId of targets) {
    const rim = nearestRim(g, fleet, galId);
    const d = dist(fleet, rim);
    if (d < bd) { bd = d; toGal = galId; dest = rim; }
  }
  const crossing = {
    id: 'x' + fleet.id + '-' + g.turn, fleetId: fleet.id, pid: p ? p.id : fleet.playerId,
    fromGal, toGal, origin: { q: fleet.q, r: fleet.r }, dest,
    startedTurn: g.turn, status: 'crossing', supply: 100, midVoidDone: false,
    totalDist: Math.max(1, bd)
  };
  nw.crossings.push(crossing);
  const destName = toGal === 0 ? 'the home galaxy' : DEFS[toGal].name;
  H.fx(g, 'banner', { text: 'VOID CROSSING BEGINS', color: '#63eaff',
    sub: `${fleet.name} leaves the rim for ${destName} — supply and hull will tell` });
  H.beat(g, 'crossing', `${fleet.name} slips the rim shoals and commits to the deep void. There is no chart for what is out there, only a dotted arc and a dwindling supply gauge.`, 8);
  H.log(g, `${fleet.name} begins a void crossing toward ${destName}. Attrition applies each cycle in deep void; tenders, medevac ships and supply convoys halve it.`, 'event');
  Chronicle.add(g, `${fleet.name} departs on a void crossing toward ${destName}.`, 'crossing', { pid: crossing.pid });
  return crossing;
}
function finishCrossing(g, H, p, fleet, galId) {
  const nw = ensure(g, H);
  const crossing = nw.crossings.find(c => c.fleetId === fleet.id && c.status === 'crossing');
  if (crossing) {
    crossing.status = 'landfall'; crossing.endedTurn = g.turn;
    crossing.dest = { q: fleet.q, r: fleet.r };
    const where = galId === 0 ? 'the home galaxy' : DEFS[galId].name;
    H.fx(g, 'banner', { text: 'LANDFALL', color: galId ? DEFS[galId].color : '#63eaff',
      sub: `${fleet.name} makes landfall in ${where} after ${g.turn - crossing.startedTurn + 1} cycles in the void` });
    H.beat(g, 'landfall', `${fleet.name} comes out of the dark into ${where}. The arc on the chart closes. Whatever lives here knows you have arrived.`, 9);
    H.log(g, `${fleet.name} makes landfall in ${where}.`, 'event');
    Chronicle.add(g, `${fleet.name} makes landfall in ${where}.`, 'landfall', { pid: fleet.playerId, gal: galId });
  }
  if (galId > 0) activate(g, H, galId, p);
  return crossing;
}
/* Called by engine after a captain's move (and reconciled in tick for
 * standing-order movement). fromGal = galaxy the fleet left. */
function onFleetMoved(g, H, p, fleet, from) {
  if (!g.universeMap || !g.universeMap.multi || fleet.owner !== 'terran') return;
  const nw = ensure(g, H);
  const t = tileOf(g, fleet);
  const active = nw.crossings.find(c => c.fleetId === fleet.id && c.status === 'crossing');
  if (t && t.deepVoid && t.shoal == null && !active) {
    const fromTile = g.tiles[key(from.q, from.r)];
    startCrossing(g, H, p, fleet, fromTile && fromTile.gal > 0 ? fromTile.gal : 0);
  } else if (t && !t.deepVoid && t.gal != null && active && t.gal !== active.fromGal) {
    finishCrossing(g, H, p, fleet, t.gal);
  } else if (t && t.gal > 0 && !nw.galaxies[t.gal].contacted) {
    activate(g, H, t.gal, p);
  }
}

/* ─────────────────────── per-cycle simulation ─────────────────────── */
function stepToward(g, f, target, mp) {
  /* Greedy hex walk inside the fleet's own galaxy; new-world fleets
   * never enter deep void or another continent (tileGate mirrors). */
  let left = mp, moved = false;
  while (left > 0 && dist(f, target) > 0) {
    const options = SF.neighbors(f.q, f.r)
      .map(n => g.tiles[key(n.q, n.r)])
      .filter(t => t && t.t !== 'hole' && !t.deepVoid &&
        (f.gal == null || t.gal === f.gal) && !occupiedAt(g, t.q, t.r, f))
      .sort((a, b) => dist(a, target) - dist(b, target));
    const next = options[0];
    if (!next || dist(next, target) >= dist(f, target)) break;
    f.q = next.q; f.r = next.r; left--; moved = true;
  }
  return moved;
}
const terranIn = (g, galId) => g.fleets.filter(f =>
  f.owner === 'terran' && f.hp > 0 && !f.embarkedOn && galOf(g, f) === galId);
const nearest = (list, from) => list.slice().sort((a, b) => dist(a, from) - dist(b, from))[0];

function tickCrossings(g, H) {
  const nw = g.newWorld;
  for (const fleet of g.fleets.filter(f => f.owner === 'terran' && f.hp > 0 && !f.embarkedOn)) {
    const t = tileOf(g, fleet);
    if (!t) continue;
    let crossing = nw.crossings.find(c => c.fleetId === fleet.id && c.status === 'crossing');
    if (t.deepVoid && t.shoal == null) {
      if (!crossing) {
        const p = g.players.find(x => x.id === fleet.playerId);
        crossing = startCrossing(g, H, p, fleet, 0);
      }
      if (!crossing) continue;
      /* Supply attrition: the void taxes hull every cycle. It cripples
         but never kills outright — an expedition can always limp home
         (plan D5 default), it just arrives a wreck. */
      const supported = g.fleets.some(x => x !== fleet && x.owner === 'terran' &&
        x.playerId === fleet.playerId && x.hp > 0 && dist(x, fleet) <= 1 &&
        (['fleet_tender', 'medevac_ship', 'supply_convoy'].includes(x.design) ||
         ['medic', 'xenomedics'].includes(x.unitDesign)));
      const exotic = H.hasTech && H.hasTech(g, 'exoticdrive', fleet.playerId);
      const dmg = exotic ? 0 : supported ? 1 : 3;
      crossing.supply = Math.max(0, crossing.supply - (supported ? 6 : 14));
      if (dmg > 0 && fleet.hp > 1) {
        const before = fleet.hp;
        H.applyDamage(fleet, dmg);
        if (fleet.hp < 1) fleet.hp = 1;
        if (before !== fleet.hp || fleet.shield >= 0) {
          H.log(g, `Void attrition: ${fleet.name} loses ${dmg} to the dark (supply ${crossing.supply}%).${supported ? ' Support ships halve the toll.' : ''}`, 'combat');
          H.fx(g, 'hazard', { q: fleet.q, r: fleet.r, hazard: 'void', damage: dmg, name: 'DEEP VOID' });
        }
      }
      const progress = 1 - dist(fleet, crossing.dest) / crossing.totalDist;
      if (!crossing.midVoidDone && progress >= .45) {
        crossing.midVoidDone = true;
        H.beat(g, 'crossing', `Halfway across the void, ${fleet.name}'s sensors find a cold, regular signal — something out here was built, and it is still counting. The crew does not stop.`, 7);
        H.log(g, `${fleet.name} passes the midpoint of the crossing. A cold regular signal fades astern, unanswered.`, 'event');
        H.fx(g, 'banner', { text: 'MID-VOID', sub: `${fleet.name} · supply ${crossing.supply}%`, color: '#63eaff', small: true });
      }
    } else if (crossing && !t.deepVoid && t.gal != null && t.gal !== crossing.fromGal) {
      finishCrossing(g, H, g.players.find(x => x.id === fleet.playerId), fleet, t.gal);
    }
  }
  /* Prune ancient completed crossings; keep the recent arc history. */
  nw.crossings = nw.crossings.filter(c =>
    c.status === 'crossing' || g.turn - (c.endedTurn || 0) <= 6);
}

function tickVerdant(g, H) {
  const st = g.newWorld.galaxies[1];
  const visitors = terranIn(g, 1);
  /* Mycelial seeding: the network grows node by node into unclaimed
   * systems. Slow, visible, unstoppable-looking — burn nodes to stop it. */
  if (g.turn - st.lastSeedTurn >= 4 && st.nodesSeeded < 6) {
    st.lastSeedTurn = g.turn;
    const nodes = g.strongholds.filter(s => s.faction === 'mycelial');
    const site = Object.values(g.tiles)
      .filter(t => t.gal === 1 && t.t === 'system' && !t.own &&
        !occupiedAt(g, t.q, t.r) && !g.colonies.some(c => c.q === t.q && c.r === t.r))
      .sort((a, b) => Math.min(...nodes.map(n => dist(a, n)), 99) -
                      Math.min(...nodes.map(n => dist(b, n)), 99))[0];
    if (site) {
      st.nodesSeeded++;
      g.strongholds.push({ id: H.nid(g, 's'), faction: 'mycelial', kind: 'node',
        name: 'Mycelial Node', q: site.q, r: site.r, hp: 70, maxHp: 70,
        atk: 3, range: 1, gal: 1, newWorld: true });
      site.mycelial = true;
      H.log(g, `The Mycelial Concord seeds ${site.sys ? site.sys.n : 'a system'} — the network grows. Nodes can be burned, but the Concord remembers.`, 'event');
      if (H.computeTerritory) H.computeTerritory(g);
    }
  }
  /* Trade: a friendly Concord gifts food/biosphere knowledge. */
  const stance = g.factions.mycelial ? g.factions.mycelial.stance : 2;
  if (stance >= 2 && visitors.length && g.turn - st.lastGiftTurn >= 6) {
    st.lastGiftTurn = g.turn;
    const p = g.players.find(x => x.id === visitors[0].playerId);
    if (p && p.civ) {
      p.civ.resources.food = (p.civ.resources.food || 0) + 30;
      H.log(g, 'The Mycelial Concord gifts 30 food — fruiting bodies the size of shuttles, still warm.', 'diplo');
      if (H.comms) H.comms(g, 'mycelial', 'Eat. Grow. Do not burn.');
    }
  }
  /* Spore Corsairs: board and infect, never simply destroy. */
  for (const corsair of g.fleets.filter(f => f.owner === 'spore' && f.hp > 0 && !f.dormant)) {
    const prey = nearest(visitors.filter(v => !v.infected), corsair);
    if (!prey) continue;
    if (dist(corsair, prey) > 1) stepToward(g, corsair, prey, corsair.move);
    if (dist(corsair, prey) <= 1 && !prey.infected) {
      prey.infected = { turn: g.turn, gal: 1 };
      H.fx(g, 'banner', { text: 'SPORE INFECTION', color: '#5ee8a0',
        sub: `${prey.name} is infected — purge beside a Research Lab, Biosphere, or medevac ship` });
      H.beat(g, 'infection', `Spore Corsairs board ${prey.name} and leave without firing. The hull begins, very quietly, to grow.`, 8);
      H.log(g, `${prey.name} infected by Spore Corsairs. It will drift toward the nebula and sicken each cycle until purged (lab/biosphere/medevac).`, 'combat');
    }
  }
  /* Infection drift + sickness (counterplay: purgeSpores action). */
  for (const fleet of g.fleets.filter(f => f.owner === 'terran' && f.infected && f.hp > 0)) {
    const nebula = nearest(Object.values(g.tiles).filter(t => t.gal === 1 && t.t === 'nebula'), fleet);
    if (nebula && dist(fleet, nebula) > 0) {
      const before = { q: fleet.q, r: fleet.r };
      /* Drift ignores the captain's orders for one hex — telegraphed. */
      const options = SF.neighbors(fleet.q, fleet.r)
        .map(n => g.tiles[key(n.q, n.r)])
        .filter(t => t && t.t !== 'hole' && !t.deepVoid && !occupiedAt(g, t.q, t.r, fleet))
        .sort((a, b) => dist(a, nebula) - dist(b, nebula));
      if (options[0] && dist(options[0], nebula) < dist(fleet, nebula)) {
        fleet.q = options[0].q; fleet.r = options[0].r;
        H.fx(g, 'move', { id: fleet.id, path: [before, { q: fleet.q, r: fleet.r }], owner: 'terran' });
      }
    }
    if (fleet.hp > 1) { H.applyDamage(fleet, 2); if (fleet.hp < 1) fleet.hp = 1; }
    H.log(g, `${fleet.name} sickens under spore infection and drifts toward the nebula. Purge it beside a Research Lab, Biosphere, or medevac ship.`, 'combat');
  }
  /* Mother of Gardens: terraforms as she passes; provoked, she blooms
   * over whatever is near — including colonies. */
  const mother = g.fleets.find(f => f.type === 'mother_of_gardens' && f.hp > 0 && !f.dormant);
  if (mother) {
    const target = mother.shepherdTarget ||
      nearest(Object.values(g.tiles).filter(t => t.gal === 1 && t.t === 'system' && !t.bloomed), mother);
    if (target && dist(mother, target) > 0) stepToward(g, mother, target, 1);
    const here = tileOf(g, mother);
    if (here && here.t === 'system' && !here.bloomed) {
      here.bloomed = true;
      if (here.sys) here.sys.k = 'ocean';
      here.rich = Math.min(5, (here.rich || 2) + 1);
      H.log(g, `Mother of Gardens blooms over ${here.sys ? here.sys.n : 'a system'} — it is a living world now, richer and stranger.`, 'event');
      H.fx(g, 'banner', { text: 'THE BLOOM', sub: `${here.sys ? here.sys.n : 'A system'} terraformed by Mother of Gardens`, color: '#5ee8a0', small: true });
    }
    if (st.monsterProvoked) {
      const colony = nearest(g.colonies.filter(c => galOf(g, c) === 1), mother);
      if (colony && dist(mother, colony) <= 1) {
        colony.hp = Math.max(1, colony.hp - 12);
        H.log(g, `Provoked, Mother of Gardens blooms over ${colony.name} — roots through the docks, spores in the water. -12 hull.`, 'combat');
        H.fx(g, 'hazard', { q: colony.q, r: colony.r, hazard: 'bloom', damage: 12, name: 'THE BLOOM' });
      }
    }
  }
}

function tickAshen(g, H) {
  const st = g.newWorld.galaxies[2];
  const visitors = terranIn(g, 2);
  /* Forge auction: a lot every few cycles, bidding is diplomacy. */
  if (!st.auction && g.turn % 5 === 0) {
    st.auctionSeq++;
    const lots = [
      { kind: 'mercenary', label: 'Forge Clan mercenary frigate (joins your fleet)', floor: 140 },
      { kind: 'alloys', label: '120 alloys, delivered', floor: 90 },
      { kind: 'crystals', label: '60 crystals, delivered', floor: 110 }
    ];
    const lot = lots[st.auctionSeq % lots.length];
    st.auction = { ...lot, id: 'auc' + st.auctionSeq, bid: lot.floor,
      bidder: null, openedTurn: g.turn, endsTurn: g.turn + 3 };
    H.log(g, `Forge Clan auction open: ${lot.label}. Floor ${lot.floor} credits, closes cycle ${st.auction.endsTurn}. Bid from the advisor card.`, 'diplo');
    H.fx(g, 'banner', { text: 'FORGE AUCTION', sub: lot.label, color: '#ffb35c', small: true });
    if (H.comms) H.comms(g, 'forge', `Lot ${st.auctionSeq}: ${lot.label}. Do we hear ${lot.floor}?`);
  }
  if (st.auction && g.turn >= st.auction.endsTurn) {
    const auc = st.auction; st.auction = null;
    const winner = auc.bidder && g.players.find(p => p.id === auc.bidder);
    if (winner) {
      st.credit = Math.min(100, st.credit + 6);
      if (auc.kind === 'mercenary') {
        const anchor = nearest(visitors.filter(v => v.playerId === winner.id), { q: 0, r: 0 }) ||
          g.fleets.find(f => f.owner === 'terran' && f.playerId === winner.id && f.hp > 0);
        const spot = anchor && SF.ring(anchor.q, anchor.r, 1)
          .find(t => { const tile = g.tiles[key(t.q, t.r)]; return tile && tile.t !== 'hole' && !tile.deepVoid && !occupiedAt(g, t.q, t.r); });
        if (spot && H.makePlayerUnit) {
          const merc = H.makePlayerUnit(g, winner,
            { q: spot.q, r: spot.r, name: 'Forge Auction' }, 'frigate');
          merc.name = 'Forge Mercenary · ' + winner.name;
          merc.gal = 2;
        }
      } else if (winner.civ) {
        winner.civ.resources[auc.kind] = (winner.civ.resources[auc.kind] || 0) +
          (auc.kind === 'alloys' ? 120 : 60);
      }
      H.log(g, `${winner.name} wins the Forge auction (${auc.label}) for ${auc.bid} credits. Clan credit rating rises.`, 'diplo');
      H.fx(g, 'banner', { text: 'AUCTION WON', sub: auc.label, color: '#ffb35c', small: true });
    } else {
      H.log(g, `Forge auction closes unsold: ${auc.label}. The Clans note the silence.`, 'diplo');
    }
  }
  /* Claimjumpers steal infrastructure; patrols make them flee. */
  for (const jumper of g.fleets.filter(f => f.owner === 'claimjumpers' && f.hp > 0 && !f.dormant)) {
    if (st.bounty && st.bounty.fleetId === jumper.id && g.turn >= st.bounty.resolveTurn) {
      g.fleets = g.fleets.filter(x => x !== jumper);
      st.bounty = null;
      H.log(g, 'Forge bounty collected: a Claimjumper tug is towed into First Forge in pieces. The Clans keep their contracts.', 'diplo');
      H.fx(g, 'banner', { text: 'BOUNTY COLLECTED', sub: 'Claimjumper removed by Forge mercenaries', color: '#ffb35c', small: true });
      continue;
    }
    const guard = visitors.find(v => (v.atk || 0) > 0 && dist(v, jumper) <= 2);
    const lootTiles = Object.values(g.tiles).filter(t => t.gal === 2 &&
      (t.structure || t.mine || t.infrastructure || t.cityBuilding));
    if (guard) {
      const away = SF.neighbors(jumper.q, jumper.r)
        .map(n => g.tiles[key(n.q, n.r)])
        .filter(t => t && t.t !== 'hole' && !t.deepVoid && t.gal === 2 && !occupiedAt(g, t.q, t.r, jumper))
        .sort((a, b) => dist(b, guard) - dist(a, guard))[0];
      if (away) { jumper.q = away.q; jumper.r = away.r; }
      continue;
    }
    const target = nearest(lootTiles, jumper);
    if (!target) continue;
    if (dist(jumper, target) > 0) stepToward(g, jumper, target, jumper.move);
    if (dist(jumper, target) === 0) {
      const stolen = target.structure ? target.structure.id
        : target.mine ? 'mine' : target.infrastructure ? 'supply line' : 'district';
      const ownerPid = (target.structure || target.infrastructure || {}).ownerPid;
      delete target.structure; delete target.mine;
      delete target.infrastructure; delete target.cityBuilding;
      jumper.loot = (jumper.loot || 0) + 1;
      H.fx(g, 'banner', { text: 'CLAIMJUMPERS', color: '#ffb35c',
        sub: `Your ${stolen} was towed away — patrol within 2 hexes or post a Forge bounty` });
      H.log(g, `Claimjumpers steal your ${stolen} at ${target.sys ? target.sys.n : target.q + ',' + target.r}. They never fire a shot. Patrols, garrisons, or a Forge bounty stop them.`, 'combat');
      H.beat(g, 'claimjumpers', 'Claimjumpers tow away your infrastructure in the night, running lights off, paperwork forged. The Ashen Crown calls this business.', 6);
      void ownerPid;
    }
  }
  /* The Kiln eats belts, drawn to industry. */
  const kiln = g.fleets.find(f => f.type === 'kiln' && f.hp > 0 && !f.dormant);
  if (kiln) {
    const foundries = g.colonies.filter(c => galOf(g, c) === 2 &&
      (c.buildings || []).some(b => ['foundry', 'orbitalWorks', 'refinery'].includes(b)));
    const belts = Object.values(g.tiles).filter(t => t.gal === 2 && t.t === 'asteroid');
    const lure = kiln.lureTarget && g.tiles[key(kiln.lureTarget.q, kiln.lureTarget.r)];
    const target = lure && lure.t === 'asteroid' ? lure
      : foundries.length && g.turn % 2 === 0 ? nearest(foundries, kiln)
      : nearest(belts, kiln);
    if (target && dist(kiln, target) > 0) stepToward(g, kiln, target, 1);
    const here = tileOf(g, kiln);
    if (here && here.t === 'asteroid') {
      here.t = 'system'; here.rich = 5; here.slag = true;
      here.sys = { n: 'Slagfall', k: 'forge' };
      here.res = 'titanium'; here.resStock = 60;
      delete here.hazard;
      H.log(g, 'The Kiln eats an asteroid belt and leaves a slag system behind — alloy-rich, still glowing. Someone will want that.', 'event');
      H.fx(g, 'banner', { text: 'THE KILN FEEDS', sub: 'A belt becomes a slag system', color: '#ffb35c', small: true });
    }
    const colony = nearest(g.colonies.filter(c => galOf(g, c) === 2), kiln);
    if (colony && dist(kiln, colony) <= 1 && (colony.buildings || []).includes('foundry')) {
      colony.hp = Math.max(1, colony.hp - 10);
      H.log(g, `The Kiln batters ${colony.name}, drawn to its foundries. -10 hull. Lure it to a belt or shut the forges down.`, 'combat');
    }
  }
}

function tick(g, H) {
  if (!g.universeMap || !g.universeMap.multi) return;
  const nw = ensure(g, H);
  tickCrossings(g, H);
  /* Dormant galaxies simulate nothing (perf + surprise, plan §10). */
  if (nw.galaxies[1].contacted) tickVerdant(g, H);
  if (nw.galaxies[2].contacted) tickAshen(g, H);
  if (H.computeVisible) H.computeVisible(g);
}

/* Hostile-act memory: ecological harm is permanent; Forge credit falls. */
function onHostileAct(g, H, p, target) {
  if (!g.newWorld || !g.newWorld.multi) return;
  const owner = target.owner || target.faction;
  if (owner === 'mycelial') {
    const st = g.newWorld.galaxies[1];
    st.ecologicalHarm++;
    if (target.type === 'mother_of_gardens') st.monsterProvoked = true;
    if (g.factions.mycelial) g.factions.mycelial.stance = 0;
    H.log(g, 'The Mycelial Concord remembers this ecological harm. Permanently. The network turns hostile.', 'diplo');
    if (H.comms) H.comms(g, 'mycelial', 'We remember. We will always remember.');
  } else if (owner === 'forge') {
    const st = g.newWorld.galaxies[2];
    st.credit = Math.max(0, st.credit - 25);
    if (target.type === 'kiln') st.monsterProvoked = true;
    if (g.factions.forge && st.credit < 20) g.factions.forge.stance = 0;
    H.log(g, `Forge Clan credit rating falls to ${st.credit}. Contracts remember what captains forget.`, 'diplo');
  }
}
function onMonsterKilled(g, H, e, byPlayer) {
  if (!g.newWorld || !g.newWorld.multi) return;
  if (e.type === 'kiln') {
    const st = g.newWorld.galaxies[2]; st.monsterDead = true;
    const t = tileOf(g, e);
    if (t) { t.hazard = 'radiation'; t.slag = true; }
    if (byPlayer && byPlayer.civ) byPlayer.civ.resources.alloys = (byPlayer.civ.resources.alloys || 0) + 150;
    H.fx(g, 'banner', { text: 'THE KILN FALLS', color: '#ffb35c',
      sub: '+150 alloys from the heart — and a radiation storm where it died' });
    H.beat(g, 'kiln', 'The Kiln cracks open like a furnace door. Its alloy heart is yours. So is the radiation storm boiling out of the wreck.', 9);
    Chronicle.add(g, 'The Kiln is killed. Its heart yields 150 alloys; its death leaves a radiation storm.', 'monster', { gal: 2 });
  } else if (e.type === 'mother_of_gardens') {
    const st = g.newWorld.galaxies[1]; st.monsterDead = true; st.ecologicalHarm += 5;
    if (g.factions.mycelial) g.factions.mycelial.stance = 0;
    H.fx(g, 'banner', { text: 'MOTHER OF GARDENS FALLS', color: '#5ee8a0',
      sub: 'The Reach goes very quiet. The Concord will never forgive this.' });
    Chronicle.add(g, 'Mother of Gardens is killed. The Verdant Reach mourns; the Concord remembers forever.', 'monster', { gal: 1 });
  }
}

/* ─────────────────────── counterplay actions ─────────────────────── */
function act(g, H, p, fleet, type, a) {
  const nw = ensure(g, H);
  if (!nw.multi) throw Error('There is no New World in this universe.');
  if (type === 'purgeSpores') {
    const target = a.id ? g.fleets.find(x => x.id === a.id && x.owner === 'terran' && x.playerId === p.id) : fleet;
    if (!target || !target.infected) throw Error('Select an infected ship to purge.');
    const labColony = g.colonies.some(c => c.ownerPid === p.id && dist(c, target) <= 1 &&
      (c.buildings || []).some(b => ['lab', 'biosphere', 'dataCenter'].includes(b)));
    const medic = g.fleets.some(x => x !== target && x.owner === 'terran' &&
      x.playerId === p.id && x.hp > 0 && dist(x, target) <= 1 &&
      (x.design === 'medevac_ship' || ['medic', 'xenomedics'].includes(x.unitDesign)));
    if (!labColony && !medic) throw Error('Purge spores beside a colony with a Research Lab or Planetary Biosphere, or beside a Medevac/medic unit.');
    if (target.ap < 1) throw Error('The infected ship needs an action point for the purge.');
    target.ap--; delete target.infected;
    H.log(g, `${target.name} is purged of spore infection. The growth dies screaming, very quietly.`, 'event');
    H.fx(g, 'heal', { q: target.q, r: target.r, amount: 0 });
    return { purged: target.id };
  }
  if (type === 'shepherdMother') {
    const mother = g.fleets.find(f => f.type === 'mother_of_gardens' && f.hp > 0);
    if (!mother) throw Error('Mother of Gardens is gone.');
    if (!fleet || dist(fleet, mother) > 2) throw Error('Bring a scout/survey ship within 2 hexes of Mother of Gardens to shepherd her.');
    if (!['scout', 'explorer', 'anomaly_surveyors'].includes(fleet.unitDesign) &&
        !['survey_cruiser', 'void_seeker', 'captain_ship'].includes(fleet.design)) {
      throw Error('Shepherding needs a scout, explorer, survey cruiser, Void Seeker, or your Captain Ship.');
    }
    if (fleet.ap < 1) throw Error('No action points remaining.');
    if ((p.civ.resources.food || 0) < 20) throw Error('Shepherding costs 20 food — a lure of engineered pollen.');
    p.civ.resources.food -= 20; fleet.ap--;
    const q = Number(a.q), r = Number(a.r);
    const dest = Number.isInteger(q) && Number.isInteger(r) && g.tiles[key(q, r)] &&
      g.tiles[key(q, r)].gal === 1 ? { q, r }
      : nearest(Object.values(g.tiles).filter(t => t.gal === 1 && t.t === 'system' &&
          !g.colonies.some(c => c.q === t.q && c.r === t.r)), mother);
    mother.shepherdTarget = dest ? { q: dest.q, r: dest.r } : null;
    g.newWorld.galaxies[1].monsterProvoked = false;
    H.log(g, `${p.name} shepherds Mother of Gardens toward ${dest && g.tiles[key(dest.q, dest.r)].sys ? g.tiles[key(dest.q, dest.r)].sys.n : 'open nebula'} with a pollen lure. She follows, vast and incurious.`, 'event');
    H.fx(g, 'banner', { text: 'SHEPHERDED', sub: 'Mother of Gardens turns aside', color: '#5ee8a0', small: true });
    return { shepherded: true };
  }
  if (type === 'forgeBid') {
    const st = nw.galaxies[2];
    if (!st.contacted) throw Error('The Forge Clans have not been contacted yet.');
    if (!st.auction) throw Error('No Forge auction is open. Lots open every five cycles after landfall.');
    const amount = Math.floor(Number(a.amount) || 0);
    if (amount <= st.auction.bid) throw Error(`Bid must beat the current ${st.auction.bid} credits.`);
    if ((p.civ.resources.credits || 0) < amount) throw Error(`You need ${amount} credits to bid that.`);
    if (st.auction.bidder && st.auction.bidder !== p.id) {
      const prev = g.players.find(x => x.id === st.auction.bidder);
      if (prev && prev.civ) prev.civ.resources.credits += st.auction.bid; /* refund outbid */
    }
    if (st.auction.bidder === p.id) p.civ.resources.credits += st.auction.bid;
    p.civ.resources.credits -= amount;
    st.auction.bid = amount; st.auction.bidder = p.id;
    H.log(g, `${p.name} bids ${amount} credits at the Forge auction (${st.auction.label}).`, 'diplo');
    return { bid: amount, endsTurn: st.auction.endsTurn };
  }
  if (type === 'forgeBounty') {
    const st = nw.galaxies[2];
    if (!st.contacted) throw Error('The Forge Clans have not been contacted yet.');
    const jumper = a.id ? g.fleets.find(x => x.id === a.id && x.owner === 'claimjumpers' && x.hp > 0)
      : g.fleets.find(x => x.owner === 'claimjumpers' && x.hp > 0 && !x.dormant);
    if (!jumper) throw Error('No Claimjumpers are active in the Ashen Crown.');
    if (st.bounty) throw Error('A Forge bounty is already outstanding.');
    if ((p.civ.resources.credits || 0) < 120) throw Error('A Forge bounty costs 120 credits.');
    p.civ.resources.credits -= 120;
    st.bounty = { fleetId: jumper.id, pid: p.id, resolveTurn: g.turn + 1 };
    st.credit = Math.min(100, st.credit + 3);
    H.log(g, `${p.name} posts a 120-credit Forge bounty on the Claimjumpers. The Clans always collect.`, 'diplo');
    return { bounty: jumper.id, resolveTurn: st.bounty.resolveTurn };
  }
  if (type === 'lureKiln') {
    const kiln = g.fleets.find(f => f.type === 'kiln' && f.hp > 0);
    if (!kiln) throw Error('The Kiln is dead.');
    const q = Number(a.q), r = Number(a.r), t = g.tiles[key(q, r)];
    if (!t || t.gal !== 2 || t.t !== 'asteroid') throw Error('Lure The Kiln to an asteroid belt hex in the Ashen Crown.');
    if (!fleet || dist(fleet, kiln) > 3) throw Error('Bring a ship within 3 hexes of The Kiln to lay the lure.');
    if (fleet.ap < 1) throw Error('No action points remaining.');
    if ((p.civ.resources.alloys || 0) < 30) throw Error('A Kiln lure costs 30 alloys of slag bait.');
    p.civ.resources.alloys -= 30; fleet.ap--;
    kiln.lureTarget = { q, r };
    H.log(g, `${p.name} lays a slag lure — The Kiln turns toward the belt at ${q},${r}, away from the foundries.`, 'event');
    return { lured: true };
  }
  throw Error('Unknown New World action.');
}

/* Fog-safe public state: arcs always (couch drama), galaxy detail only
 * after contact, codex only once unlocked. */
function publicState(g) {
  const nw = g.newWorld;
  if (!nw || !nw.multi) return { multi: false, crossings: [], galaxies: [], codex: [] };
  return {
    multi: true,
    crossings: nw.crossings.map(c => {
      const fleet = g.fleets.find(f => f.id === c.fleetId);
      const cur = fleet ? { q: fleet.q, r: fleet.r } : c.dest;
      return { id: c.id, fleetId: c.fleetId, pid: c.pid, fromGal: c.fromGal,
        toGal: c.toGal, origin: c.origin, dest: c.dest, current: cur,
        status: c.status, supply: c.supply, startedTurn: c.startedTurn,
        progress: c.status === 'landfall' ? 1
          : Math.max(0, Math.min(1, 1 - dist(cur, c.dest) / c.totalDist)) };
    }),
    galaxies: [1, 2].map(galId => {
      const st = nw.galaxies[galId], def = DEFS[galId];
      if (!st.contacted) return { gal: galId, contacted: false, dormant: true };
      return { gal: galId, contacted: true, dormant: false, name: def.name,
        faction: def.faction, raider: def.raider, monster: def.monsterName,
        monsterDead: st.monsterDead, mystery: def.mystery, skew: def.skew,
        ecologicalHarm: st.ecologicalHarm, credit: st.credit,
        auction: st.auction ? { ...st.auction } : null,
        bounty: st.bounty ? { ...st.bounty } : null };
    }),
    codex: nw.codex.map(c => ({ ...c }))
  };
}

module.exports = {
  DEFS, NEW_FACTIONS, MONSTER_TYPES, VOID_FAST, voidCost, tileGate,
  ensure, activate, startCrossing, finishCrossing, onFleetMoved,
  tick, act, onHostileAct, onMonsterKilled, publicState, galOf
};
