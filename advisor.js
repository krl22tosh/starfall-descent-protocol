'use strict';
// Deterministic, rules-aware captain advisor. It never changes game state.
//
// 12.27.1 (Karl's screenshot): building cards must name the building, its
// exact cost, where to build it, and any shortfall — "Expand scientific
// capacity" left him guessing while 11 alloys short of a Research Lab.
// Costs mirror engine.js BUILD (advisor cannot require engine: engine
// requires advisor). A regression test ties these numbers to BUILD so
// they cannot drift silently.
const Combat = require('./combat'); /* 12.38.0 turret/combat advice; combat requires only shared.js, no cycle */
const BUILDING_ADVICE = {
  lab:      { name: 'Research Lab',       benefit: '+4 research per turn, accelerating technology and unlocking stronger units, sensors and exploration tools', cost: { alloys: 50, crystals: 10, credits: 40 } },
  shipyard: { name: 'Shipyard',           benefit: 'lets your civilization commission dedicated spacecraft instead of relying only on its starting flotilla, and repairs fleets in orbit', cost: { alloys: 60, crystals: 20, credits: 80 } },
  barracks: { name: 'Planetary Barracks', benefit: 'unlocks ground-force recruitment to capture rival strongholds and help protect your colonies', cost: { alloys: 45, credits: 35 } },
  defense:  { name: 'Defense Grid', benefit: 'is a turret unit (range 2, attack 8, 60 HP) that fires on hostiles in range every cycle and adds +40 city hull', cost: { alloys: 45, crystals: 15, credits: 50 } },
};
function buildingBody(p, id) {
  const b = BUILDING_ADVICE[id];
  const res = p.civ?.resources || {};
  const parts = Object.entries(b.cost).map(([k, v]) => `${v} ${k}`);
  const costText = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  const short = Object.entries(b.cost).filter(([k, v]) => (res[k] || 0) < v)
    .map(([k, v]) => `${v - Math.floor(res[k] || 0)} more ${k}`);
  const afford = short.length ? `You need ${short.join(', ')}.` : 'You can afford it now.';
  return `${b.name}: ${b.benefit}. It costs ${costText}. ${afford} Build it via OPEN COLONIES \u2192 OPEN CITY PLANNER, then place the ${b.name} district in your city's territory.`;
}
function recommend(g, p) {
  if (!g || !p) return [];
  const out = [];
  const own = g.colonies.filter(c => c.ownerPid === p.id);
  const units = g.fleets.filter(f => f.owner === 'terran' && f.playerId === p.id && f.hp > 0);
  const has = id => (p.techs || []).includes(id);
  const add = (id, priority, title, body, tab = 'map', unitId = null, extra = null) => out.push({ id, priority, title, body, tab, unitId, ...(extra || {}) });
  if (!own.length) {
    const settler = units.find(f => f.unitDesign === 'settler');
    if (settler) {
      // 12.20: name the exact discounted first-colony cost, whether it is
      // affordable now, and the nearest suitable system, so a new captain
      // can act on this advice in the same cycle instead of guessing.
      const cost = { credits: 120, alloys: 25, food: 5 };
      const res = p.civ?.resources || {};
      const short = Object.entries(cost).filter(([k, v]) => (res[k] || 0) < v).map(([k, v]) => `${v - Math.floor(res[k] || 0)} more ${k}`);
      const dist = (a, b) => Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs((a.q + a.r) - (b.q + b.r)));
      const site = Object.values(g.tiles || {}).filter(t => t.t === 'system' &&
        !g.colonies.some(c => c.q === t.q && c.r === t.r) &&
        !(g.strongholds || []).some(s => s.q === t.q && s.r === t.r) &&
        (!t.own || t.own === 'terran' || t.own === `player:${p.id}`))
        .sort((a, b) => dist(settler, a) - dist(settler, b))[0];
      const where = site ? ` Nearest suitable system: ${site.sys?.n || `${site.q},${site.r}`}, ${dist(settler, site)} sector${dist(settler, site) === 1 ? '' : 's'} from your Settler Convoy.` : '';
      const afford = short.length ? ` You still need ${short.join(', ')}.` : ' You can afford it now.';
      add('found-home', 100, 'Found your first settlement', `Your expedition needs a permanent base. First colony costs ${cost.credits} credits, ${cost.alloys} alloys and ${cost.food} food (discounted; later colonies cost more) and is founded with a shipyard and Defense Grid, so it can defend itself.${afford}${where} The frontier is quiet for roughly the first ten cycles — use them to settle.`, 'map', settler.id);
    }
  } else {
    if (!p.researching) add('research', 74, 'Choose a research direction', 'Select a technology that supports your next strategic goal. Propulsion expands reach; sensors improve awareness; weapons and defense protect your investments.', 'research');
    if (!own.some(c => c.buildings.includes('shipyard'))) add('shipyard', 78, 'Build a Shipyard', buildingBody(p, 'shipyard'), 'cities');
    if (!own.some(c => c.buildings.includes('lab') || c.buildings.includes('dataCenter') || c.buildings.includes('academy'))) add('science', 72, 'Build a Research Lab', buildingBody(p, 'lab'), 'cities');
    if (!own.some(c => c.buildings.includes('barracks'))) add('barracks', 66, 'Build Planetary Barracks', buildingBody(p, 'barracks'), 'cities');
    if ((p.civ?.resources?.food || 0) < Math.max(40, own.reduce((n,c)=>n+(c.pop||1)*6,0)) || (!own.some(c=>c.buildings.includes('farm')||c.buildings.includes('biosphere')) && (p.civ?.resources?.food || 0) < 90)) add('food', 82, 'Food reserves are low', 'Prioritize agriculture or a food-producing colony specialization before population growth stalls.', 'cities');
    if (!has('sensors') && has('carto')) add('sensors', 58, 'Improve deep-space awareness', 'Deep Space Sensor Networks reveal distant contacts and improve anomaly detection.', 'research');
  }
  // 12.10.0 near-miss nudge: a directive that is mostly done is the cheapest reward on the board.
  try { const dv = require('./directives').view(g, p); const near = dv.list.filter(x => !x.empty && !x.done && x.pct >= 60).sort((a, b) => b.pct - a.pct)[0];
    if (near) add('directive-near', 90, `Almost there: ${near.title}`, `${near.progress} of ${near.target} done. Finishing it pays out now${near.caches ? ' and recovers a salvage cache' : ''}${dv.streak ? `, and keeps your ${dv.streak}-cycle streak alive` : ''}.`, 'map');
    if (dv.caches > 0) add('cache-ready', 70, `${dv.caches} salvage cache${dv.caches === 1 ? '' : 's'} waiting`, 'Open them from the Command Directives panel. Pity timers guarantee a rare, epic and legendary on schedule.', 'map'); } catch (_) {}
  const idleCities = own.filter(c => !(c.queue && c.queue.length));
  if (idleCities.length) add('idle-city', 84, `${idleCities.length} cit${idleCities.length===1?'y has':'ies have'} nothing in production`, `${idleCities.slice(0,3).map(c=>c.name).join(', ')}${idleCities.length>3?' and more':''} could be building districts, wonders or units. Production never carries over, so an empty queue wastes the cycle.`, 'cities');
  const ready = units.filter(f => (f.mp || 0) > 0 && !['settler'].includes(f.unitDesign) && !['auto_explore','fortify','alert','patrol','path','paused','engage'].includes(f.orders?.mode)); // 12.21 standing orders persist — never nag to re-issue them
  if (ready.length) add('movement', 88, `${ready.length} unit${ready.length===1?'':'s'} still have movement`, 'Cycle through units with remaining movement and use their actions before ending the cycle.', 'map', ready[0].id);
  const paused = units.filter(f => f.orders?.mode === 'paused');
  if (paused.length) add('paused-route', 97, `${paused[0].name} paused its route`, `It stopped for ${paused[0].orders.reason || 'review'} and will resume automatically within two cycles. Issue new orders now if you want it to do something else${paused[0].unitDesign === 'settler' ? ' — a settler that never resumes never founds' : ''}.`, 'map', paused[0].id);
  if ((p.fleetUpkeep?.excess || 0) > 0) add('fleet-upkeep', 80, 'Fleet upkeep is biting', `${p.fleetUpkeep.warships} warships against a ${p.fleetUpkeep.allowance}-ship allowance costs ${p.fleetUpkeep.credits} credits, ${p.fleetUpkeep.alloys} alloys and ${p.fleetUpkeep.crystals || 0} crystals every cycle, and the cost grows quadratically with every hull over the line. Grow colonies and population to raise the allowance, or scrap hulls you do not need.`, 'cities');
  // 12.23 victory pacing legibility: a ready victory that is gated by
  // the Leviathan must read as story, not a locked door.
  const doomResolved = !!g.doom?.defeated || g.turn >= (g.doom?.turn || 45) + 15;
  if (!doomResolved) {
    const ready = [];
    if (has('exoticdrive') && (g.galaxy?.endgame?.progress?.[p.id] || 0) >= 3) ready.push('Technological Ascension');
    const allied = Object.values(g.playerDiplomacy || {}).filter(r => r && r.status === 'allied').length;
    const friendly = ['choir', 'syndicate', 'helix'].filter(fid => g.factions?.[fid]?.stance >= 4).length;
    if (allied + friendly >= 3) ready.push('Diplomatic Unity');
    const rivalsAlive = ['choir', 'syndicate', 'helix'].some(fid => g.fleets.some(f => f.owner === fid && f.hp > 0) || g.colonies.some(c => c.ownerFaction === fid));
    if (!rivalsAlive && g.turn >= 25) ready.push('Military Conquest');
    if (ready.length) add('victory-gate', 95, `${ready[0]} is ready — the Leviathan must fall first`, `Your civilization has earned ${ready.join(' and ')}, but no victory can be claimed while the Void Leviathan lives. It awakens on cycle ${g.doom?.turn || 45}; destroy it, or outlast it for 15 cycles after awakening, and the victory is yours the moment the doom resolves.`, 'map');
  }
  const hexDist = (a, b) => Math.max(Math.abs(a.q-b.q), Math.abs(a.r-b.r), Math.abs((a.q+a.r)-(b.q+b.r)));
  // 12.26 sensor warning: telegraphed inbound hostiles get a countdown card.
  const inbound = (g.galactic?.incoming || []).filter(i => i.ownerPid === p.id);
  if (inbound.length) { const inc = inbound[0], left = Math.max(0, inc.arriveTurn - g.turn);
    add('inbound-warning', 98, `Sensors: hostiles inbound to ${inc.targetName}`, `${inc.kind === 'first-battle' ? 'Frontier raiders are' : 'A hostile probe is'} expected to warp in at the territory edge in ${left} cycle${left === 1 ? '' : 's'}. Keep a warship near ${inc.targetName}; when they arrive, tap ENGAGE and your ship will close and attack on its own. Your Defense Grid helps too — this is a fight you can win.`, 'map'); }
  // 12.36.3 (Karl, tablet): never ask ENGAGE for an enemy the player
  // cannot see. Trigger range (3 from a unit / 4 from a colony) exceeded
  // typical vision (2), so publicState withheld the foe in fog while the
  // advisor still demanded engagement — and quoted colony distance even
  // when a distant unit triggered it. Require actual visibility to this
  // player (mirrors engine computeVisible), real hostility (choir /
  // leviathan always; syndicate / helix only at stance 0, as engine
  // isHostile), and no cloaked/dormant/noncombatant contacts.
  const colonyVision = c => { const tier = Math.max(1, Number(c.tier) || 1), territory = Math.min(3, (c.capital ? 2 : 1) + Math.floor((tier - 1) / 2));
    const vision = 2 + (has('carto') ? 1 : 0) + ((c.buildings || []).includes('sensorArray') ? 2 + Math.floor(((c.buildingLevels?.sensorArray || 1) - 1) / 2) : 0) + ((c.buildings || []).includes('sensorOutpost') ? 3 : 0);
    return Math.max(territory, vision); };
  const visibleToMe = f => units.some(u => !u.embarkedOn && hexDist(u, f) <= (u.vision || 2))
    || own.some(c => hexDist(c, f) <= colonyVision(c))
    || Object.values(g.tiles || {}).some(t => t.structure && t.structure.ownerPid === p.id && ['sensorOutpost','commsRelay','antiCloak'].includes(t.structure.id) && hexDist(t, f) <= (t.structure.id === 'antiCloak' ? 4 : 3));
  const hostile = f => f.owner === 'leviathan' || f.owner === 'choir' || ((f.owner === 'syndicate' || f.owner === 'helix') && g.factions?.[f.owner]?.stance === 0);
  const enemies = g.fleets.filter(f => f.hp > 0 && !f.embarkedOn && !f.dormant && !f.noncombatant && (!f.cloak || f.detected) && hostile(f) && visibleToMe(f) && (units.some(u=>hexDist(u,f)<=3) || own.some(c=>hexDist(c,f)<=4)));
  if (enemies.length) { const nearest = f => Math.min(...units.map(u=>hexDist(u,f)), ...own.map(c=>hexDist(c,f)), 99);
    const foe = enemies.slice().sort((a,b)=>nearest(a)-nearest(b))[0];
    const warship = units.filter(u => (u.atk || 0) > 0 && u.domain !== 'ground').sort((a,b)=>hexDist(a,foe)-hexDist(b,foe))[0];
    const first = foe.firstBattle;
    const anchor = warship || own.slice().sort((a,b)=>hexDist(a,foe)-hexDist(b,foe))[0] || units[0];
    const dq = foe.q - anchor.q, dr = foe.r - anchor.r;
    const dir = (dq === 0 && dr === 0) ? 'on top of' : `${Math.abs(dr) >= Math.abs(dq) ? (dr < 0 ? 'north' : 'south') : (dq < 0 ? 'west' : 'east')}${Math.abs(dr) >= Math.abs(dq) && dq ? (dq < 0 ? 'west' : 'east') : Math.abs(dq) > Math.abs(dr) && dr ? (dr < 0 ? 'north' : 'south') : ''} of`;
    const where = `${foe.name || 'A hostile ship'} is ${hexDist(anchor, foe)} sector${hexDist(anchor, foe) === 1 ? '' : 's'} ${dir} ${anchor.name || 'your colony'} (hex ${foe.q},${foe.r}) and closing.`;
    add('threat', 99, first ? 'Raiders approaching — your first battle' : 'Hostile contact — ENGAGE', `${where} ${warship ? `Tap ENGAGE and ${warship.name} will close with it and attack every cycle without pausing — no need to steer.` : 'Commission or move a warship to intercept.'} ${first ? 'These raiders are weaker than your Defense Grid plus one warship. Win this and your civilization has proven it can defend itself.' : ''}`, 'map', warship ? warship.id : null, warship ? { action: 'engage', targetId: foe.id } : null); }
  const uncontacted = Object.values(g.factions || {}).filter(f => !f.met && f.id !== 'leviathan' && !f.gal && !['mycelial','forge','spore','claimjumpers'].includes(f.id));
  if (uncontacted.length && units.some(u=>u.unitDesign==='scout'||u.unitDesign==='explorer')) add('contact', 45, 'Seek new diplomatic contacts', 'A dedicated scout or explorer can uncover independent powers and open new communication and trade opportunities.', 'diplomacy');
  // 12.22 city expansion legibility: say why a city is not growing.
  if (own.length) {
    const capOf = c => 5+(c.capital?2:0)+(c.buildings.includes('housing')?3+Math.max(0,(c.buildingLevels?.housing||1)-1):0)+(c.buildings.includes('biosphere')?2+Math.max(0,(c.buildingLevels?.biosphere||1)-1):0)+((Math.max(1,Number(c.tier)||1)-1)*2);
    const food = p.civ?.resources?.food || 0;
    const capped = own.filter(c => (c.pop||1) >= capOf(c));
    if (food <= 20) add('city-hungry', 86, 'Cities cannot grow: food at or below 20', `Population growth needs a food stockpile above 20 (now ${Math.floor(food)}). Build farms or a biosphere, or set a colony to agriculture specialty. Each new citizen also eats 10 food, and surplus above granary storage spoils — feed growth, don't hoard.`, 'cities');
    else if (capped.length) add('city-capped', 76, `${capped[0].name} is at its population cap`, `${capped.map(c=>c.name).slice(0,3).join(', ')} cannot grow past the cap. Habitat Arcology (+3) and Biosphere (+2) raise it, and cities now advance tier automatically at population 3/5/7/9/10, expanding territory, district slots and capacity.`, 'cities');
    const penalized = own.filter(c => (c.growthPenalty||0) > 0);
    if (penalized.length && food > 20) add('city-penalty', 68, `${penalized[0].name} growth is penalized`, `A growth penalty is slowing ${penalized[0].name}. Prosperity policy, agriculture specialty and a biosphere each add +1 growth per cycle to outpace it.`, 'cities');
    const res = p.civ?.resources || {};
    if (!g.doom?.defeated && (res.credits||0) >= 4000 && (res.alloys||0) >= 960 && (res.crystals||0) >= 560)
      add('economic-gate', 92, 'Economic Dominance is close — but gated', 'Your economy is nearing Economic Dominance thresholds, but no victory can trigger until the Void Leviathan is defeated. Spend the surplus on the task force that kills it.', 'cities');
  }
  if ((g.galaxy?.threats?.selected||[]).some(t=>['active','critical','cataclysmic'].includes(t.stage))) add('galactic-threat', 94, 'Galactic threat activity', 'A major threat is active and will strike a colony every few cycles. Defense Grids halve the damage and warships stationed nearby cut it further — defend expansions, and contribute to countermeasures to end it.', 'diplomacy');
  /* 12.35.0 Phase 7 landfall directives (plan §7/§10): the crossing
     arc and each continent's counterplay, named with exact actions —
     never wiki-only knowledge. */
  const nw = g.newWorld;
  if (nw && nw.multi) {
    const infected = units.find(u => u.infected);
    if (infected) add('spore-purge', 98, `Purge the spores from ${infected.name}`,
      'Spore Corsairs infected this ship; it drifts toward the nebula and sickens every cycle. Move it beside a colony with a Research Lab or Planetary Biosphere (or a Medevac/medic unit), select it, and use PURGE SPORES. Guns do not cure this.', 'map', infected.id);
    const crossing = (nw.crossings || []).find(c => c.pid === p.id && c.status === 'crossing');
    if (crossing) {
      const ship = units.find(u => u.id === crossing.fleetId);
      add('crossing', 93, `Void crossing: ${ship ? ship.name : 'expedition'} at ${crossing.supply}% supply`,
        'Supply attrition taxes hull every cycle in deep void (it cripples, never quite kills — you can always limp home). A fleet tender, medevac ship or supply convoy alongside halves the toll. Keep moving toward the far rim; landfall wakes whatever lives there.', 'map', crossing.fleetId);
    } else if (has('void_navigation') && !nw.galaxies[1].contacted && !nw.galaxies[2].contacted) {
      const scout = units.find(u => ['scout','explorer'].includes(u.unitDesign) || ['survey_cruiser','void_seeker','captain_ship'].includes(u.design)) || units[0];
      add('launch-crossing', 89, 'Launch a void crossing — the New World waits',
        'Void Navigation is researched: the deep void is open. Survey, colony and support hulls cross at 2 move per hex, warships at 3, and attrition applies each cycle. Stage at the eastern rim shoals, bring a tender if you can, and cross to the Verdant Reach (nebula, food-rich) or the Ashen Crown (asteroids, alloy-rich). First landfall is a first-contact moment.', 'map', scout ? scout.id : null);
    } else if (!has('void_navigation') && (has('gravmap') || has('slip'))) {
      add('void-nav-next', 62, 'Void Navigation opens the New World',
        'Two distant galaxies sit across the deep void, dormant until landfall. Void Navigation (needs Gravitational Mapping + Slipstream Engines) is the Cartography moment that opens the crossing. Until then you may hug the rim shoals, no farther.', 'research');
    }
    for (const galId of [1, 2]) {
      const st = nw.galaxies[galId];
      if (!st.contacted) continue;
      const mineThere = g.colonies.some(c => c.ownerPid === p.id &&
        g.tiles[`${c.q},${c.r}`] && g.tiles[`${c.q},${c.r}`].gal === galId);
      const shipThere = units.find(u => g.tiles[`${u.q},${u.r}`] && g.tiles[`${u.q},${u.r}`].gal === galId);
      if (!mineThere && shipThere) add('landfall-colony-' + galId, 91,
        galId === 1 ? 'Found a colony in the Verdant Reach' : 'Found a colony in the Ashen Crown',
        galId === 1
          ? 'You have made landfall but hold no ground. Bring a Settler Convoy across (ark hulls cross at 2 move/hex) and found beside the bloomed, food-rich systems — before the Mycelial network seeds them all. Do not burn nodes unless you mean war: the Concord remembers ecological harm forever.'
          : 'You have made landfall but hold no ground. Bring a Settler Convoy across and found near the slag systems and belts — then guard your infrastructure: Claimjumpers steal what patrols do not watch, and the Forge Clans auction mercenaries to whoever bids.',
        'map', shipThere.id);
    }
    const ashen = nw.galaxies[2];
    if (ashen.contacted && ashen.auction) add('forge-auction', 87,
      `Forge auction: ${ashen.auction.label}`,
      `Current bid ${ashen.auction.bid} credits, closes cycle ${ashen.auction.endsTurn}. Your Clan credit rating is ${ashen.credit}. Bid with the FORGE BID action on any ship in the Ashen Crown (amount in credits); outbid captains are refunded. The Clans sell to whoever is winning — including, next time, against you.`, 'diplomacy');
    const jumpers = g.fleets.some(f => f.owner === 'claimjumpers' && f.hp > 0 && !f.dormant);
    if (ashen.contacted && jumpers && g.colonies.some(c => c.ownerPid === p.id && g.tiles[`${c.q},${c.r}`]?.gal === 2)) {
      add('claimjumpers', 90, 'Claimjumpers are working your claims',
        'They steal extractors, structures and supply lines from unguarded hexes and never fight fleets. Keep a warship within 2 hexes of your infrastructure, garrison it, or post a 120-credit Forge bounty (FORGE BOUNTY action) and let the Clans collect.', 'map');
    }
    const mother = g.fleets.find(f => f.type === 'mother_of_gardens' && f.hp > 0 && !f.dormant);
    if (mother && nw.galaxies[1].monsterProvoked) add('mother-provoked', 96,
      'Mother of Gardens is provoked',
      'She will bloom over nearby colonies. Shepherd her away instead of shooting: scout/survey ship within 2 hexes, SHEPHERD action, 20 food for the pollen lure. Killing her makes the Concord hostile forever.', 'map');
    const kiln = g.fleets.find(f => f.type === 'kiln' && f.hp > 0 && !f.dormant);
    if (kiln && g.colonies.some(c => c.ownerPid === p.id && g.tiles[`${c.q},${c.r}`]?.gal === 2 && (c.buildings || []).includes('foundry'))) {
      add('kiln', 88, 'The Kiln is drawn to your foundries',
        'It eats asteroid belts and leaves alloy-rich slag systems, but battering foundry colonies is its other hobby. Lure it to a belt (ship within 3 hexes, LURE THE KILN, 30 alloys), starve it away from industry, or kill it for +150 alloys and a radiation storm.', 'map');
    }
  }
  /* 12.38.0 combat/turret advice: promotions, offline guns, coverage. */
  const promotable = units.find(u => (u.pendingPromotion || 0) > 0);
  if (promotable) add('promotion', 93, `${promotable.name} has a promotion ready`,
    `Combat XP earned a promotion. Select the unit in UNIT COMMAND and choose: ${Combat.promotionOptions(promotable).map(o => o.name).join(', ') || 'a promotion'}. Promotions are permanent.`, 'map', promotable.id);
  for (const c of own) {
    const turrets = Combat.colonyTurrets(g, c);
    const offline = turrets.find(t => !t.operational);
    if (offline) add('turret-offline', 96, `${c.name}'s ${offline.label} is OFFLINE`,
      `Its HP pool is empty (${offline.hp}/${offline.maxHp}), so it cannot fire and the city defense strength is down. It repairs +8 HP per cycle while no hostile is within ${offline.range + 1} hexes — drive raiders off or station a warship there.`, 'cities');
    else {
      const hurt = turrets.find(t => t.hp < t.maxHp * .5);
      if (hurt) add('turret-damaged', 82, `${c.name}'s ${hurt.label} is damaged (${hurt.hp}/${hurt.maxHp} HP)`,
        `It still fires (range ${hurt.range}, attack ${hurt.atk}, targeting ${hurt.targeting}) and repairs +8 HP per quiet cycle. Upgrading the building raises its HP pool.`, 'cities');
    }
    if (!turrets.length && (c.buildings || []).length >= 2)
      add('build-turret', 71, `${c.name} has no turret`, buildingBody(p, 'defense'), 'cities');
    const covered = turrets.filter(t => t.operational).flatMap(t =>
      (g.fleets || []).filter(f => f.hp > 0 && f.owner !== 'terran' && !f.noncombatant
        && Math.max(Math.abs(f.q - t.q), Math.abs(f.r - t.r), Math.abs((f.q + f.r) - (t.q + t.r))) <= t.range)
        .map(f => ({ t, f })));
    if (covered.length) add('turret-coverage', 90, `${c.name}'s turrets have targets in range`,
      `${covered.map(({ t, f }) => `${t.label} (attack ${t.atk}, range ${t.range}) will fire on ${f.name}`).join('; ')} when the cycle resolves. Check the attack preview before engaging — flanking and fortifying change the odds.`, 'map');
  }
  if (!out.length) add('frontier', 35, 'The frontier awaits', 'Survey unexplored systems, develop specialized colonies and build relationships with civilizations you have encountered.', 'map');
  return out.sort((a,b)=>b.priority-a.priority).slice(0,4);
}

// 12.10.0 — end-of-turn readiness: what the player is about to leave on the table.
function readiness(g, p) {
  if (!g || !p) return { total: 0, idleUnits: [], idleCities: [], noResearch: false };
  const own = g.colonies.filter(c => c.ownerPid === p.id);
  const idleUnits = g.fleets.filter(f => f.owner === 'terran' && f.playerId === p.id && f.hp > 0 && !f.embarkedOn && !f.convoy && (f.mp || 0) > 0 && (!f.orders || !f.orders.mode || f.orders.mode === 'none') && !(f.unitDesign === 'settler' && own.length === 0 && false))
    .map(f => ({ id: f.id, name: f.name, mp: f.mp, ap: f.ap }));
  const idleCities = own.filter(c => !(c.queue && c.queue.length)).map(c => ({ id: c.id, name: c.name }));
  const noResearch = !!(own.length && !p.researching);
  return { total: idleUnits.length + idleCities.length + (noResearch ? 1 : 0), idleUnits, idleCities, noResearch };
}
module.exports = { recommend, readiness, BUILDING_ADVICE };
