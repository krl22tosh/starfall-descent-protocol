'use strict';
/* STARFALL turn resolution — production, the three AI-run factions (plus the Void Leviathan),
   the world-event table, the deterministic fallback director, and victory checks.
   An LLM director (ai.js) can steer doctrines, events and narration, but every number is applied here. */
const E = require('./engine');
const Galactic = require('./galactic');
const Galaxy = require('./galaxy');
const LivingFrontier = require('./living_frontier');
const { SF, rollN, pick, DIFF, FACTIONS, STANCE } = E;
const { key, dist } = SF;
const Directives = require('./directives');
const Crew = require('./crew');
const Pacing = require('./pacing');
const Personality = require('./personality');
const Training = require('./training');

const DOCTRINES = ['hunt', 'raid', 'guard', 'expand'];
const EVENT_KINDS = ['ion_storm', 'windfall', 'plague', 'rebellion', 'derelict', 'reinforce', 'signal_pulse', 'incident', 'station_awakened', 'pirate_raid', 'ancient_signal', 'none'];

const TAUNTS = {
  choir: ['We hear your engines. They sing so softly.', 'Every colony is a note. We will tune them.', 'Join the chorus, little ships.', 'The song grows louder at the Reach.', 'Sleep, and be harmonized.'],
  syndicate: ['Nice colonies. Shame if something happened to them.', 'The Belt takes its tithe — one way or another.', 'Pay up, Concord, or we collect in scrap.', 'Our guns are cheaper than your diplomats.', 'Everything out here is for sale. Including you.'],
  helix: ['Your growth is… statistically interesting.', 'The Combine observes. The Combine remembers.', 'Trade is a form of knowledge.', 'Your expansion has been logged.'],
  leviathan: ['…', 'THE KEY TURNS.', 'YOU ARE LOUD.']
};
const HEADLINES = {
  hunt: ['{F} SWEEPS THE REACH', '{F} HUNTS THE CONCORD', '{F} CLOSES IN'],
  raid: ['{F} RAIDS THE OUTPOSTS', '{F} STRIKES AT THE FRONTIER', '{F} CIRCLES YOUR COLONIES'],
  guard: ['THE REACH HOLDS ITS BREATH', 'A FRAGILE QUIET', 'THE DARK WATCHES'],
  expand: ['{F} SPREADS ACROSS THE VOID', '{F} CLAIMS NEW GROUND']
};
const EVENT_TEXT = {
  ion_storm: ['An ion storm rips through the lanes, scorching every hull it touches.', 'Magnetic thunder rolls across the Reach.'],
  windfall: ['A lost trade convoy broadcasts a bounty claim your logistics office gladly honors.', 'A passing prospector fleet pays a docking tithe.'],
  plague: ['A blight in the hydroponics decks spoils part of the food stores.', 'Spoilage in the supply chain eats into the granaries.'],
  rebellion: ['Dock unions strike on the frontier; influence drains away.', 'A pamphlet war flares across the colonies, souring the Concord’s image.'],
  derelict: ['Long-range arrays pick up a faint derelict signature out in the dark.', 'A forgotten wreck drifts into sensor range.'],
  reinforce: ['A hostile war-fleet drops out of hyperspace at its stronghold.', 'Fresh enemy hulls roll off the slipways.'],
  signal_pulse: ['The Shattered Signal pulses and every hive-mind answers, frenzied.', 'A dissonant spike from the beacon sets the Choir screaming.'],
  incident: ['A border incident strains diplomatic channels.', 'A misread transponder code nearly sparks a skirmish.'],
  station_awakened: ['An abandoned orbital defense station powers up and begins broadcasting hostile IFF codes.', 'A dormant military platform awakens in an unclaimed system.'],
  pirate_raid: ['Syndicate raiders are probing a frontier supply route.', 'Pirate scouts have found a poorly defended approach to the frontier.'],
  ancient_signal: ['A precursor signal blooms in a distant sector. Exploration teams may find something extraordinary.', 'A strange signal appears beyond the mapped lanes.']
};

/* ───────────────────────────── PRODUCTION ───────────────────────────── */
/* 12.10.0 — City queue completion (was inline). Fixes: wonders were looked up only in BUILD so they never
   completed (resources were spent for nothing); duplicate wonders when two civs raced; builds/XP/achievements
   never credited for queued districts; a construction hex lost to another structure silently voided the project. */
function projectHexFree(g, p, t) { return !!t && t.t !== 'hole' && t.own === `player:${p.id}` && !t.structure && !t.cityBuilding && !t.mine && !t.defense && !t.infrastructure && !g.colonies.some(c => c.q === t.q && c.r === t.r); }
function refundProject(g, p, q, fraction) {
  const paid = q && q.paid; if (!paid || !p.civ) return {};
  const back = {}; for (const k of Object.keys(paid)) { const n = Math.floor((Number(paid[k]) || 0) * fraction); if (n > 0) { p.civ.resources[k] = (p.civ.resources[k] || 0) + n; back[k] = n; } }
  return back;
}
function completeCityProject(g, p, c, q) {
  if (q.kind === 'unit') { const unit = E.makePlayerUnit(g, p, c, q.item); E.log(g, `${q.name} commissioned at ${c.name}.`, 'econ'); E.fx(g, 'build', { q: unit.q, r: unit.r, name: q.name, color: p.color, unit: true }); return true; }
  const def = E.BUILD[q.item] || E.WONDERS[q.item]; const wonder = !!(q.wonderPlacement || (def && def.wonder));
  if (!def) { refundProject(g, p, q, 1); E.log(g, `${q.name} could not be completed at ${c.name}; its cost was refunded.`, 'econ'); return false; }
  if (!wonder && c.buildings.includes(q.item)) { refundProject(g, p, q, 1); return false; }
  if (wonder && g.wonders.includes(q.item)) { const back = refundProject(g, p, q, 1); E.log(g, `${q.name} was completed elsewhere first. ${c.name}'s materials were returned to the treasury.`, 'econ'); E.fx(g, 'banner', { text: 'WONDER LOST', sub: `${q.name} already stands in the Reach`, color: '#ff647f', small: true }); return false; }
  // Find a valid hex: the chosen one if still free, otherwise the nearest free hex in the city's territory.
  let site = { q: Number.isInteger(q.q) ? q.q : c.q, r: Number.isInteger(q.r) ? q.r : c.r };
  if (!projectHexFree(g, p, g.tiles[key(site.q, site.r)]) || (site.q === c.q && site.r === c.r)) {
    const tier = Math.max(1, Math.min(6, Number(c.tier) || 1)), radius = Math.min(3, (c.capital ? 2 : 1) + Math.floor((tier - 1) / 2));
    const alt = SF.ring(c.q, c.r, radius).filter(h => (h.q !== c.q || h.r !== c.r) && projectHexFree(g, p, g.tiles[key(h.q, h.r)]) && !g.colonies.some(x => x.q === h.q && x.r === h.r)).sort((a, b) => dist(a, site) - dist(b, site))[0];
    if (!alt) { refundProject(g, p, q, 1); E.log(g, `${q.name} at ${c.name} lost its construction site and no open hex remained; the cost was refunded.`, 'econ'); return false; }
    E.log(g, `${q.name} was moved to ${alt.q},${alt.r}; the original hex was no longer available.`, 'econ'); site = { q: alt.q, r: alt.r };
  }
  c.buildings.push(q.item); c.buildingLevels = c.buildingLevels || {}; c.buildingLevels[q.item] = 1; c.buildingSites = c.buildingSites || [];
  const entry = { id: q.item, q: site.q, r: site.r, level: 1, wonder }; E.Combat.ensureTurret(entry, 1); c.buildingSites.push(entry);
  const tile = g.tiles[key(site.q, site.r)]; if (tile) tile.cityBuilding = { cityId: c.id, buildingId: q.item, level: 1, ownerPid: p.id, wonder };
  if (wonder) { c.wonders = c.wonders || []; c.wonders.push(q.item); g.wonders.push(q.item); }
  g.colonies.forEach(x => { const old = x.maxHp; x.maxHp = E.colonyMaxHp(g, x); x.hp = Math.min(x.maxHp, x.hp + Math.max(0, x.maxHp - old)); }); // 12.21: clamp — hull never sits over its maximum
  p.builds = (p.builds || 0) + 1; if (p.t) p.t.builds = (p.t.builds || 0) + 1; E.gainXp(g, p, wonder ? 80 : 12);
  E.log(g, wonder ? `WONDER COMPLETED: ${q.name} at ${c.name}!` : `${q.name} completed at ${c.name}.`, wonder ? 'sys' : 'econ');
  if (wonder) { E.fx(g, 'wonder', { q: site.q, r: site.r, name: q.name, desc: def.desc, color: p.color }); E.beat(g, 'wonder', `${p.name} completes the ${q.name} at ${c.name}. Nothing like it has stood in the Reach in a thousand years.`, 8); E.award(g, 'wonder_maker', p); E.refreshAll(g); }
  else E.fx(g, 'build', { q: site.q, r: site.r, name: q.name, color: p.color });
  return true;
}

function produce(g) {
  g.colonies.forEach(c=>{if(c.maxHp&&c.hp>c.maxHp)c.hp=c.maxHp;}); // 12.21: hull clamp (faction capitals showed 210/120)
  const aggregate = { credits:0, alloys:0, crystals:0, food:0, research:0, influence:0 };
  const cityIncome = (c, p) => {
    const y = E.KINDS[c.kind] ? E.KINDS[c.kind].y : {}, tier=Math.max(1,Number(c.tier)||1), m = (1 + (c.pop - 1) * .2) * (1 + (tier-1)*.06), level=id=>Math.max(1,Number(c.buildingLevels?.[id])||1), scale=id=>1+.25*(level(id)-1);
    const xeno = E.hasTech(g,'xeno',p.id) ? 1.25 : 1, fab = E.hasTech(g,'fab',p.id) ? 1.25 : 1;
    const inc = { credits:3, alloys:0, crystals:0, food:-(c.pop||1)*1.5, influence:c.capital?2:1, research:0 };
    for (const r in y) if (r !== 'research') inc[r] = (inc[r]||0) + y[r]*m*(r==='food'?xeno:r==='alloys'?fab:1);
    if (c.buildings.includes('lab')) inc.research += 4*scale('lab');
    if (c.buildings.includes('foundry')) inc.alloys += 5*fab*scale('foundry');
    if (c.buildings.includes('farm')) inc.food += 5*xeno*scale('farm');
    if (c.buildings.includes('market')) { inc.credits += 6*scale('market'); const stock=p.civ.stockpiles||{}; if(stock.helium>0){stock.helium--;inc.credits+=8;} }
    if (c.buildings.includes('refinery')) { const stock=p.civ.stockpiles||{}; if(stock.titanium>0){stock.titanium--;inc.alloys+=4;} if(stock.xenocrystal>0){stock.xenocrystal--;inc.crystals+=3;} }
    if (c.buildings.includes('precursor_archive')) { inc.research += 6*scale('precursor_archive'); inc.crystals += 2*scale('precursor_archive'); }
    if (c.buildings.includes('dataCenter')) { inc.research += 4; const stock=p.civ.stockpiles||{}; if(stock['rare-earth']>0){stock['rare-earth']--;inc.research+=3;} }
    if (c.buildings.includes('academy')) inc.research += 7;
    if (c.buildings.includes('biosphere')) inc.food += 8*xeno;
    if (c.buildings.includes('tradeHub')) inc.credits += 10*scale('tradeHub');
    if (c.buildings.includes('orbitalWorks')) inc.alloys += 8*scale('orbitalWorks');
    if (c.buildings.includes('shieldDome')) inc.influence += 1*scale('shieldDome');
    if (c.buildings.includes('embassy')) inc.diplomacy = (inc.diplomacy||0)+2;
    if (c.buildings.includes('consulate')) inc.diplomacy = (inc.diplomacy||0)+1;
    if (c.buildings.includes('diplomaticQuarter')) inc.diplomacy = (inc.diplomacy||0)+3;
    if (c.buildings.includes('commsHub')) inc.diplomacy = (inc.diplomacy||0)+3;
    if (c.buildings.includes('intelligence')) inc.diplomacy = (inc.diplomacy||0)+2;
    if (c.buildings.includes('commandFortress')) inc.diplomacy = (inc.diplomacy||0)+1;
    // Each building is a local economic engine. Its level scales its output, while
    // deposits inside this settlement's owned territory provide matching inputs.
    const deposits=Object.values(g.tiles).filter(t=>t.res&&t.structure?.id==='extractor'&&t.structure.ownerPid===p.id&&t.own===`player:${p.id}`&&dist(c,t)<=(c.territoryRadius||((c.capital?2:1)+Math.floor((tier-1)/2))));
    const resourceCounts={}; for(const t of deposits)resourceCounts[t.res]=(resourceCounts[t.res]||0)+1;
    // Deposits do not mine themselves. Only a built, supplied extractor produces resources.
    // Specialist buildings turn the settlement's local deposits into additional output.
    if(c.buildings.includes('refinery')){inc.alloys+=(resourceCounts.titanium||0)*2*scale('refinery');inc.crystals+=(resourceCounts.xenocrystal||0)*2*scale('refinery');}
    if(c.buildings.includes('dataCenter'))inc.research+=(resourceCounts['rare-earth']||0)*2*scale('dataCenter');
    if(c.buildings.includes('market'))inc.credits+=(resourceCounts.helium||0)*2*scale('market');
    if(c.buildings.includes('extractor')){for(const [res,count] of Object.entries(resourceCounts)){p.civ.stockpiles[res]=(p.civ.stockpiles[res]||0)+count*scale('extractor');}}
    const specialty = c.specialty || 'balanced';
    if (specialty === 'industrial') inc.alloys *= 1.25;
    if (specialty === 'science') inc.research *= 1.25;
    if (specialty === 'agriculture') inc.food *= 1.25;
    if (specialty === 'commerce') inc.credits *= 1.25;
    if (specialty === 'fortress') inc.influence += 2;
    if (specialty === 'extraction') { const tile = g.tiles[key(c.q,c.r)]; if (tile && tile.res) p.civ.stockpiles[tile.res] = (p.civ.stockpiles[tile.res] || 0) + 1; }
    c.lastProduction={credits:Math.floor(inc.credits||0),alloys:Math.floor(inc.alloys||0),crystals:Math.floor(inc.crystals||0),food:Math.floor(inc.food||0),research:Math.floor(inc.research||0),influence:Math.floor(inc.influence||0),deposits:{...resourceCounts}};
    return inc;
  };
  for (const p of g.players) {
    p.civ = p.civ || { resources:{credits:420,alloys:105,crystals:38,food:70,influence:12}, stockpiles:{} };
    const R=p.civ.resources, cities=g.colonies.filter(c=>c.ownerPid===p.id), inc={credits:0,alloys:0,crystals:0,food:0,influence:0,research:0,diplomacy:0};
    for (const c of cities) {
      const ci=cityIncome(c,p); for(const k in ci) inc[k]+=ci[k];
      c.growth=Number(c.growth)||0; c.queue=c.queue||[];
      const cap=5+(c.capital?2:0)+(c.buildings.includes('housing')?3+Math.max(0,(c.buildingLevels?.housing||1)-1):0)+(c.buildings.includes('biosphere')?2+Math.max(0,(c.buildingLevels?.biosphere||1)-1):0)+((Math.max(1,Number(c.tier)||1)-1)*2), threshold=4+Math.floor(Math.max(0,(c.pop||1)-1)/3)*2;
      // 12.22 city expansion: population grows when fed and below cap;
      // each new citizen consumes 10 food, and reaching a tier population
      // threshold (3/5/7/9/10) automatically advances the city tier —
      // territory, district slots, pop cap and hull all expand with it.
      // Tier-up used to be a manual button scripted/new captains never
      // pressed, so cities visibly never expanded.
      c.growthState = R.food<=20 ? 'hungry' : c.pop>=cap ? 'capped' : (c.growthPenalty||0)>0 && Math.max(0,(p.civ.policy==='prosperity'?2:1)+(c.specialty==='agriculture'?1:0)+(c.buildings.includes('biosphere')?1:0)-(c.growthPenalty||0))===0 ? 'penalized' : 'growing';
      if(R.food>20 && c.pop<cap){c.growth+=Math.max(0,(p.civ.policy==='prosperity'?2:1)+(c.specialty==='agriculture'?1:0)+(c.buildings.includes('biosphere')?1:0)-(c.growthPenalty||0));if(c.growth>=threshold){c.pop++;c.growth-=threshold;R.food=Math.max(0,R.food-10);E.log(g,`${c.name} grows to population ${c.pop}.`, 'econ');E.fx(g,'found',{q:c.q,r:c.r,name:c.name,growth:true});}}
      { const minPop=[0,1,3,5,7,9,10], names=['','Orbital Space Station','Planetary Colony','Planetary City','Metropolis','Megalopolis','Planetopia']; let tier=Math.max(1,Math.min(6,Number(c.tier)||1));
        while(tier<6 && (c.pop||1)>=minPop[tier+1]){ tier++; c.tier=tier; const oldMax=c.maxHp||0; c.maxHp=E.colonyMaxHp(g,c); c.hp=Math.min(c.maxHp,(c.hp||0)+Math.max(0,c.maxHp-oldMax)+15); E.log(g,`${c.name} expands into a ${names[tier]} (tier ${tier}). Territory, district slots and population capacity grow with it.`,'econ'); E.fx(g,'found',{q:c.q,r:c.r,name:`${names[tier].toUpperCase()} RISING`,color:p.color}); E.beat(g,'wonder',`${c.name} becomes a ${names[tier]}, a new landmark of your civilization.`,6); } }
      if(c.queue.length){const q=c.queue[0], industry=2+(c.pop||1)+(c.buildings.includes('foundry')?2:0)+(p.civ.policy==='industrial'?2:0);q.progress+=industry;if(q.progress>=q.required){completeCityProject(g,p,c,q);c.queue.shift();}}
      if(!g.fleets.some(f=>f.owner!=='terran'&&f.hp>0&&dist(f,c)<=2))c.hp=Math.min(c.maxHp,c.hp+5+(c.buildings.includes('shieldDome')?8*(1+.25*((c.buildingLevels?.shieldDome||1)-1)):0)+E.colonyRelicBonus(c,'regen'));
    }
    inc.credits += (g.tradeRoutes||[]).filter(r=>{const a=g.colonies.find(c=>c.id===r.a),b=g.colonies.find(c=>c.id===r.b);const other=a&&a.ownerPid===p.id?b:a; if(!other)return false;const blocked=g.fleets.some(f=>f.hp>0&&f.owner!=='terran'&&(E.isHostile(g,f.owner)||f.owner==='syndicate')&&((a&&dist(f,a)<=2)||(b&&dist(f,b)<=2)));if(blocked)return false;if(other.ownerPid===p.id)return true; if(other.ownerPid)return E.playerRelation(g,p.id,other.ownerPid).status==='allied'; return !!(other.ownerFaction&&g.factions[other.ownerFaction]&&g.factions[other.ownerFaction].stance>=4);}).length*5;
    if(p.civ.government==='Technocracy')inc.research*=1.15;
    if(p.civ.government==='Merchant League')inc.credits*=1.12;
    if(p.civ.government==='Militarist Directorate')inc.alloys*=1.12;
    if(p.civ.government==='Ecological Compact')inc.food*=1.15;
    if(p.civ.government==='Republic')inc.influence+=1;
    const edict = p.civ.edict && p.civ.edict.expires >= g.turn ? p.civ.edict.id : null;
    if (edict === 'industrial_drive') inc.alloys *= 1.35;
    if (edict === 'research_consortium') inc.research *= 1.35;
    if (edict === 'frontier_charter') inc.influence *= 1.5;
    if (edict === 'public_works') { inc.credits *= 1.3; inc.food *= 1.3; }
    if (edict === 'fortress_protocol') cities.forEach(c => { c.hp = Math.min(c.maxHp, c.hp + 8); });
    const age = E.civilizationEra(g,p.id);
    if (age.index >= 1) inc.alloys *= 1.05;
    if (age.index >= 2) { inc.credits *= 1.05; inc.research *= 1.05; }
    if (age.index >= 3) { inc.credits *= 1.1; inc.research *= 1.1; }
    if(p.civ.policy==='industrial')inc.alloys*=1.2;
    if(p.civ.policy==='research')inc.research*=1.2;
    if(p.civ.policy==='expansion')inc.influence+=2;
    if(p.civ.policy==='prosperity')inc.credits*=1.15;
    if(p.civ.policy==='defense')cities.forEach(c=>{c.hp=Math.min(c.maxHp,c.hp+2);});
    const ownBeacons=(g.beacons||[]).filter(b=>b.ownerPid===p.id), connectedBeaconIds=new Set();
    const frontier=ownBeacons.filter(b=>cities.some(c=>dist(c,b)<=4)); frontier.forEach(b=>connectedBeaconIds.add(b.id));
    while(frontier.length){const current=frontier.shift();ownBeacons.forEach(b=>{if(!connectedBeaconIds.has(b.id)&&dist(current,b)<=6){connectedBeaconIds.add(b.id);frontier.push(b);}});}
    // Automated extraction stations produce directly; no mobile mining units or cargo shuttles.
    Object.values(g.tiles).forEach(t=>{const st=t.structure;if(!st||st.ownerPid!==p.id)return;const id=st.id;if(id==='extractor'&&t.res&&t.own===`player:${p.id}`&&(t.resStock??36)>0){const linked=t.infrastructure?.ownerPid===p.id||g.colonies.some(c=>c.ownerPid===p.id&&dist(c,t)<=2)||Object.values(g.tiles).some(x=>x.infrastructure?.ownerPid===p.id&&dist(x,t)<=1);if(linked){t.resStock=Math.max(0,(t.resStock??36)-(st.level||1));p.civ.stockpiles[t.res]=(p.civ.stockpiles[t.res]||0)+(st.level||1);if(t.res==='titanium')inc.alloys+=2;if(t.res==='helium')inc.credits+=3;if(t.res==='xenocrystal')inc.crystals+=2;if(t.res==='rare-earth')inc.research+=2;if(t.resStock===0)E.log(g,`The ${t.res} deposit at ${t.sys?.n||`${t.q},${t.r}`} is exhausted.`,'econ');}}else if(id==='researchOutpost')inc.research+=3;else if(id==='powerStation')inc.credits+=4;else if(id==='agricultureDome')inc.food+=4;else if(id==='embassy')inc.influence+=1;});
    const diplomacyAP = (inc.diplomacy||0) + (E.hasTech(g,'diplomacy',p.id)?1:0) + Object.values(g.tiles).filter(t=>t.structure?.ownerPid===p.id).reduce((n,t)=>n+({embassy:2,consulate:1,diplomaticQuarter:3,commsHub:3,intelligence:2,commandFortress:1}[t.structure.id]||0),0);
    p.civ.diplomacyIncome=diplomacyAP; p.civ.diplomacyAP=Math.min(20,(p.civ.diplomacyAP||0)+diplomacyAP);
    ownBeacons.forEach(b=>{if(R.credits>=1)R.credits-=1;else{b.hp-=5;if(b.hp<=0){g.beacons=g.beacons.filter(x=>x!==b);E.log(g,'A communications beacon falls dark after its upkeep is missed.','event');}}if(connectedBeaconIds.has(b.id))inc.influence+=1;});
    for(const k of ['credits','alloys','crystals','food','influence']){const n=Math.round(inc[k]||0);R[k]=Math.max(0,(R[k]||0)+n);aggregate[k]+=n;}
    // 12.22 food sink: granaries hold 150 + 50/colony + 10/population;
    // surplus above storage spoils at 25%/cycle, so feeding growing
    // cities — not hoarding thousands — is the food game.
    { const storage=150+cities.length*50+cities.reduce((n,c)=>n+(c.pop||1),0)*10; p.foodStorage=storage;
      if(R.food>storage){ const spoiled=Math.ceil((R.food-storage)*.25); R.food-=spoiled; if(g.turn%4===0)E.log(g,`Food spoilage: ${p.name} loses ${spoiled} food above granary storage (${storage}). Grow cities or build more colonies to use the surplus.`,'econ'); } }
    p.researchIncome=Math.round(inc.research||0);p.research+=(p.researchIncome||0);E.checkTech(g,p.id);
    // 12.23 fleet upkeep that binds: in the 12.22 replay captains fielded
    // 38-52 warships against allowances of 38-44 and paid only ~10-60
    // credits/cycle against thousands in income — upkeep registered but
    // never restrained. Allowance growth is slower (4 + 3/colony +
    // population/3; a developed 4-colony civilization supports ~25-29
    // warships free, a full Leviathan task force) and excess cost is
    // quadratic across three resources: 5 over ≈ 42cr/7al/2crys,
    // 10 over ≈ 110cr/15al/3crys, 20 over ≈ 320cr/40al/5crys per cycle.
    // A 45-ship armada is now a real economic choice that bleeds.
    const warships=g.fleets.filter(f=>f.owner==='terran'&&f.playerId===p.id&&f.hp>0&&!f.noncombatant&&(f.atk||0)>0&&f.unitDesign!=='settler'&&!f.mercenary).length;
    const allowance=4+cities.length*3+Math.floor(cities.reduce((n,c)=>n+(c.pop||1),0)/3);
    const excess=Math.max(0,warships-allowance);
    // 12.24 upkeep steepened again: in the 12.23 replay fleets ran
    // 28-34 against allowances of 22-29 and excess cost only 22-54
    // credits/cycle against thousands in income. Now credits
    // 12e + e^2, alloys 2e + e^2/10, crystals e/2 + e^2/50:
    // 5 over = 85cr/13al/4crys, 10 over = 220/30/7, 20 over =
    // 640/80/18 per cycle. Inside allowance (a ~25-ship task force
    // for a developed civ, ~7 for a new captain) still free.
    const upkeepCredits=excess?excess*12+excess*excess:0;
    const upkeepAlloys=excess?excess*2+Math.ceil(excess*excess/10):0;
    const upkeepCrystals=excess?Math.ceil(excess/2)+Math.ceil(excess*excess/50):0;
    if(excess){const paidCredits=Math.min(R.credits||0,upkeepCredits),paidAlloys=Math.min(R.alloys||0,upkeepAlloys),paidCrystals=Math.min(R.crystals||0,upkeepCrystals);R.credits-=paidCredits;R.alloys-=paidAlloys;R.crystals-=paidCrystals;
      if(paidCredits<upkeepCredits||paidAlloys<upkeepAlloys||paidCrystals<upkeepCrystals)E.log(g,`FLEET UPKEEP SHORTFALL: ${p.name} cannot fully maintain ${warships} warships (${excess} over the ${allowance}-ship allowance). Treasury drained; consider scrapping hulls or growing the tax base.`,'econ');
      else if(g.turn%4===0)E.log(g,`Fleet upkeep: ${p.name} pays ${upkeepCredits} credits, ${upkeepAlloys} alloys and ${upkeepCrystals} crystals to maintain ${warships} warships (${excess} over allowance).`,'econ');}
    p.fleetUpkeep={warships,allowance,excess,credits:upkeepCredits,alloys:upkeepAlloys,crystals:upkeepCrystals};
    p.civ.income={...inc}; p.civ.score=E.civilizationScore(g,p.id);
  }
  // Legacy world treasury remains a read-only aggregate for the bridge HUD and old saves.
  for(const k of ['credits','alloys','crystals','food','influence'])g.empire[k]=Math.max(0,(g.empire[k]||0)+aggregate[k]);
  g.empire.income=aggregate;
  E.computeTerritory(g);
  rivalCivilizationsAct(g);
}

function rivalCivilizationsAct(g) {
  const ids=['choir','syndicate','helix'];
  for(const fid of ids){
    const faction=g.factions[fid], cities=g.colonies.filter(c=>c.ownerFaction===fid);
    faction.aiCiv=faction.aiCiv||{credits:420,alloys:105,crystals:38,food:70,influence:12,research:0,techs:[],policy:'balanced',coloniesFounded:0};
    const civ=faction.aiCiv; civ.credits=Math.min(2500,(civ.credits||0)+cities.length*3);civ.alloys=Math.min(1500,(civ.alloys||0)+cities.reduce((n,c)=>n+(c.kind==='forge'?7:3),0));civ.food=Math.min(1000,(civ.food||0)+cities.length*3);
    // Research comes from functioning settlements, not an invisible free-tech timer.
    civ.research=(civ.research||0)+cities.reduce((n,c)=>n+2+(c.buildings.includes('lab')?4:0),0);
    const nextTech=['ion','beam','xeno','shield','fab','range','robotics','exosuits','carto','slip','sing','carrier','dreadnought'];
    const next=nextTech.find(id=>!civ.techs.includes(id));if(next&&civ.research>=(E.TECHS[next]?.cost||30)){civ.research-=E.TECHS[next]?.cost||30;civ.techs.push(next);E.log(g,`${faction.name} completes ${E.TECHS[next]?.name||next}.`,'event');}
    cities.forEach(c=>{c.buildings=c.buildings||[];c.tier=Math.max(1,Math.min(6,Number(c.tier)||1));
      // 12.23 faction cities expand like player cities: same population
      // cap (5 +2 capital +3 housing +2 biosphere +2/tier), same growth
      // threshold, citizens eat 10 food, and tier auto-advances at pop
      // 3/5/7/9/10. Before, faction capitals sat at pop 10 over a cap of
      // 7, tier 1 forever, while player capitals became Planetopias.
      { const minPop=[0,1,3,5,7,9,10], names=['','Orbital Space Station','Planetary Colony','Planetary City','Metropolis','Megalopolis','Planetopia'];
        while(c.tier<6&&(c.pop||1)>=minPop[c.tier+1]){c.tier++;const oldMax=c.maxHp||0;c.maxHp=E.colonyMaxHp(g,c);c.hp=Math.min(c.maxHp,(c.hp||0)+Math.max(0,c.maxHp-oldMax)+15);E.log(g,`${c.name} expands into a ${names[c.tier]} (tier ${c.tier}).`,'event');} }
      const cap=5+(c.capital?2:0)+(c.buildings.includes('housing')?3:0)+(c.buildings.includes('biosphere')?2:0)+(c.tier-1)*2, threshold=4+Math.floor(Math.max(0,(c.pop||1)-1)/3)*2;
      c.growth=(c.growth||0)+((civ.food||0)>20&&(c.pop||1)<cap?1:0);
      if(c.growth>=threshold&&(c.pop||1)<cap){c.pop++;c.growth-=threshold;civ.food=Math.max(0,(civ.food||0)-10);}
      c.queue=c.queue||[];if(!c.queue.length&&c.buildings.length<7&&!(g.turn%5===0&&!g.fleets.some(f=>f.owner===fid&&f.unitDesign==='settler'&&f.hp>0)&&cities.length<6)&&(!c.buildings.includes('shipyard')||factionFleets(g,fid).filter(f=>f.unitDesign!=='settler').length>=2)){const nextBuilding=['shipyard','foundry','lab','farm','housing','defense','sensorArray'].find(id=>{const b=E.BUILD[id];return !c.buildings.includes(id)&&b&&civ.credits>=(b.credits||0)&&civ.alloys>=(b.alloys||0)&&civ.crystals>=(b.crystals||0);});if(nextBuilding){const b=E.BUILD[nextBuilding];civ.credits-=b.credits||0;civ.alloys-=b.alloys||0;civ.crystals-=b.crystals||0;c.queue.push({id:'ai'+g.turn+nextBuilding,item:nextBuilding,name:b.name,progress:0,required:4});}}if(c.queue.length){c.queue[0].progress+=2;if(c.queue[0].progress>=c.queue[0].required){const item=c.queue.shift().item;if(!c.buildings.includes(item))c.buildings.push(item);}}});
    // Settlers travel through the actual map and found only when they reach a valid system.
    const settler=g.fleets.find(f=>f.owner===fid&&f.unitDesign==='settler'&&f.hp>0);
    if(settler){
      let target=g.tiles[key(settler.q,settler.r)];
      const valid=t=>t&&t.t==='system'&&!g.colonies.some(c=>c.q===t.q&&c.r===t.r)&&!g.strongholds.some(s=>s.q===t.q&&s.r===t.r)&&(!t.own||t.own===fid);
      if(!valid(target)){const sites=Object.values(g.tiles).filter(valid).sort((a,b)=>dist(settler,a)-dist(settler,b));target=sites[0];}
      if(target){if(settler.q===target.q&&settler.r===target.r&&g.turn<5){/* 12.20 frontier grace: rival settlers survey but do not found before cycle 5, so new captains are not instantly out-expanded. */}else if(settler.q===target.q&&settler.r===target.r){g.colonies.push({id:'rc'+fid+g.turn,name:target.sys.n+' '+faction.name,q:target.q,r:target.r,kind:target.sys.k,pop:2,hp:80,maxHp:80,buildings:[],wonders:[],growth:0,capital:!cities.length,ownerFaction:fid,founder:faction.name,queue:[],specialty:fid==='helix'?'science':fid==='syndicate'?'commerce':'industrial'});g.fleets=g.fleets.filter(f=>f!==settler);civ.coloniesFounded=(civ.coloniesFounded||0)+1;E.log(g,`${faction.name} establishes its first colony at ${target.sys.n} after its settler convoy arrives.`,'diplo');E.fx(g,'found',{q:target.q,r:target.r,name:target.sys.n,color:faction.color});E.beat(g,'found',`${faction.name} completes a genuine frontier settlement at ${target.sys.n}.`,4);}else if(dist(settler,target)<=1&&!g.fleets.some(x=>x!==settler&&x.hp>0&&x.q===target.q&&x.r===target.r)){const from={q:settler.q,r:settler.r};settler.q=target.q;settler.r=target.r;E.fx(g,'move',{id:settler.id,path:[from,{q:settler.q,r:settler.r}],owner:fid});}else moveToward(g,settler,target,settler.move);}
    }
    if(cities.length&&cities.length<4&&!g.fleets.some(f=>f.owner===fid&&f.unitDesign==='settler'&&f.hp>0)&&civ.credits>=120&&civ.alloys>=50&&g.turn>=14&&g.turn%7===0){const city=cities[0];civ.credits-=100;civ.alloys-=40;g.fleets.push({id:'ai'+fid+'s'+g.turn,owner:fid,type:'settler',unitDesign:'settler',domain:'ground',name:faction.name+' Settler Convoy',q:city.q,r:city.r,hp:42,maxHp:42,shield:0,maxShield:0,atk:0,move:3,vision:2,range:0,mp:0,ap:0,ev:0});E.log(g,`${faction.name} commissions a new settler convoy at ${city.name}.`,'event');}
    // New ships are commissioned from a colony's treasury and appear at its shipyard.
    if(cities.length&&g.turn>=8&&g.turn%4===0&&factionFleets(g,fid).filter(f=>f.unitDesign!=='settler').length<8&&civ.credits>=(fid==='helix'?90:75)&&civ.alloys>=(fid==='helix'?35:25)){const city=cities[g.turn%cities.length];if(city.buildings.includes('shipyard')){civ.credits-=fid==='helix'?90:75;civ.alloys-=fid==='helix'?35:25;const type=fid==='choir'?'drone':fid==='syndicate'?'raider':'patrol',u=E.makeUnit(g,fid,type,city.q,city.r);g.fleets.push(u);E.fx(g,'build',{q:u.q,r:u.r,name:u.name,color:faction.color,unit:true});E.log(g,`${faction.name} commissions ${u.name} at ${city.name}.`,'event');}}
  }
  E.computeTerritory(g);
}

/* ───────────────────────────── FACTION AI ───────────────────────────── */
const factionFleets = (g, fid) => g.fleets.filter(f => f.owner === fid && f.hp > 0);
function freeAdj(g, q, r, rad = 1) {
  const taken = k => g.fleets.some(f => f.hp > 0 && key(f.q, f.r) === k) || g.colonies.some(c => key(c.q, c.r) === k) || g.strongholds.some(s => key(s.q, s.r) === k);
  return SF.ring(q, r, rad).filter(t => (t.q !== q || t.r !== r) && g.tiles[key(t.q, t.r)] && g.tiles[key(t.q, t.r)].t !== 'hole' && (!g.tiles[key(t.q,t.r)].own||!String(g.tiles[key(t.q,t.r)].own).startsWith('player:')) && !taken(key(t.q, t.r)));
}
function playerTargets(g) {
  const t = [];
  g.fleets.forEach(f => { if (f.owner === 'terran' && f.hp > 0 && !f.cloak) t.push({ kind: 'fleet', e: f, q: f.q, r: f.r }); });
  g.colonies.forEach(c => { if (c.ownerPid) t.push({ kind: 'colony', e: c, q: c.q, r: c.r }); });
  return t;
}
const spawnType = (g, fid) => {
  const r = Math.random();
  if (fid === 'choir') return g.turn < 8 ? 'drone' : r < .4 ? 'spitter' : r < .6 ? 'brood' : 'drone';
  if (fid === 'syndicate') return g.turn < 10 ? 'raider' : r < .45 ? 'corsair' : 'raider';
  return 'patrol';
};
function spawnPhase(g, fid, bases) {
  const d = DIFF[g.diff] || 1, every = { choir: 2, syndicate: 3, helix: 5 }[fid];
  const capBase = { choir: 2 + g.turn / 3, syndicate: 1.5 + g.turn / 5, helix: 3 }[fid];
  const cap = Math.min(fid === 'helix' ? 4 : 14, Math.floor(capBase * d));
  if (g.turn % every !== 0) return;
  bases.forEach(s => {
    if (factionFleets(g, fid).length >= cap) return;
    const spot = E.pick(freeAdj(g, s.q, s.r) || []); if (!spot) return;
    const u = E.makeUnit(g, fid, spawnType(g, fid), spot.q, spot.r); g.fleets.push(u);
    E.fx(g, 'spawn', { q: u.q, r: u.r, owner: fid, id: u.id });
  });
}
function budPhase(g, fid, bases) {
  const cfg = { choir: { every: 7, from: 6, max: 6, hp: 55, kind: 'nest', nm: 'Hive' }, syndicate: { every: 10, from: 8, max: 4, hp: 65, kind: 'haven', nm: 'Haven' } }[fid];
  if (!cfg || g.turn < cfg.from || g.turn % cfg.every !== 0 || bases.length >= cfg.max || factionFleets(g, fid).length < 3) return;
  const sites = Object.values(g.tiles).filter(t => t.t === 'system' && !(g.colonies.some(c => c.q === t.q && c.r === t.r)) && !(g.strongholds.some(s => s.q === t.q && s.r === t.r)) && t.own !== 'terran' && !g.colonies.some(c => dist(c, t) < 3) && bases.some(b => dist(b, t) <= 5) && !g.fleets.some(f => f.hp > 0 && f.q === t.q && f.r === t.r));
  if (!sites.length) return;
  sites.sort((a, b) => Math.min(...bases.map(s => dist(s, a))) - Math.min(...bases.map(s => dist(s, b))));
  const t = sites[0], names = ['Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta', 'Iota'], nm = `${cfg.nm} ${names[Math.max(0, bases.length - 3 + (fid === 'syndicate' ? 3 : 0)) % names.length] || t.sys.n}`;
  const s = E.makeStronghold(g, fid, cfg.kind, nm, t, cfg.hp, 6); g.strongholds.push(s); E.computeTerritory(g);
  E.log(g, `${FACTIONS[fid].name} establishes ${nm} at ${t.sys.n}.`, 'combat');
  E.fx(g, 'bud', { q: t.q, r: t.r, faction: fid }); E.beat(g, 'bud', `${FACTIONS[fid].name} raises a new stronghold, ${nm}, and its shadow lengthens across the Reach.`, 5);
  if (g.explored[key(t.q, t.r)]) E.fx(g, 'banner', { text: nm.toUpperCase() + ' RISES', sub: FACTIONS[fid].name + ' expands.', color: FACTIONS[fid].color });
}
function chooseTarget(g, fid, F, f, bases) {
  // Rival powers only act on what their own patrols and installations can detect.
  // This prevents omniscient cross-map pursuit and makes reconnaissance meaningful.
  const sensors = [...factionFleets(g, fid), ...bases];
  const all = playerTargets(g).filter(t => sensors.some(s => dist(s, t) <= Math.max(4, (s.vision || 0) + 1)));
  if (!all.length) return null;
  // Tell the player when a rival first acquires their signature, even if the
  // rival contact is still outside the player's own visible sensor field.
  F.detectedPlayers = F.detectedPlayers || {};
  const detected = [...new Set(all.map(t => t.kind === 'fleet' ? t.e.playerId : t.e.ownerPid).filter(Boolean))];
  for (const pid of detected) if (!F.detectedPlayers[pid]) {
    F.detectedPlayers[pid] = g.turn;
    const captain = g.players.find(p => p.id === pid);
    E.log(g, `${FACTIONS[fid].name} sensors have detected ${captain ? captain.name : 'an expeditionary force'}.`, 'event');
    E.fx(g, 'banner', { text: 'HOSTILE SENSOR CONTACT', sub: `${FACTIONS[fid].name} has detected your presence`, color: FACTIONS[fid].color, small: true });
  }
  if (f.nem && f.nem.grudge) { const v = all.find(t => t.kind === 'fleet' && t.e.playerId === f.nem.grudge); if (v) return v; }
  { const biased = Personality.bias(g, fid, F, all, f); if (biased === false) return null; if (biased) return biased; }
  const byDist = arr => arr.sort((a, b) => dist(f, a) - dist(f, b))[0] || null;
  if (F.target) { const known = all.find(t => t.kind === 'colony' && t.e.id === F.target); if (known && F.doctrine !== 'guard') return known; }
  let d = F.doctrine;
  if (fid === 'leviathan') d = 'hunt';
  if (d === 'guard' || d === 'expand') {
    const near = all.filter(t => bases.some(b => dist(b, t) <= 5) || dist(f, t) <= 3); return byDist(near);
  }
  if (d === 'raid') {
    const cols = all.filter(t => t.kind === 'colony');
    if (cols.length) return cols.sort((a, b) => (dist(f, a) * 2 + (a.e.hp / a.e.maxHp) * 4) - (dist(f, b) * 2 + (b.e.hp / b.e.maxHp) * 4))[0];
  }
  return byDist(all);
}
function moveToward(g, f, t, mp, interruptOnDiscoveryOrThreat = false) {
  // 12.24: interrupt may be true (both), false (neither), or
  // {special, threat} — engage orders interrupt for neither hostile
  // contact nor discovery; they were ordered to close and fight.
  const interrupt = interruptOnDiscoveryOrThreat === true ? { special: true, threat: true }
    : interruptOnDiscoveryOrThreat && typeof interruptOnDiscoveryOrThreat === 'object' ? interruptOnDiscoveryOrThreat
    : { special: false, threat: false };
  const cf = E.costFn(g, f, key(t.q, t.r)), res = SF.dijkstra(f, cf, 70), path = SF.pathTo(res, f, t); if (!path) return;
  const steps = []; let left = mp, cur = { q: f.q, r: f.r };
  for (const s of path) {
    const c = cf(s.q, s.r); if (!Number.isFinite(c) || c > left) break;
    left -= c; cur = s; steps.push(s);
    if(interrupt.special||interrupt.threat){const tile=g.tiles[`${cur.q},${cur.r}`],special=interrupt.special&&tile?.special&&!tile.special.discovered&&!(f.reviewedSpecials||[]).includes(`${cur.q},${cur.r}`),threat=interrupt.threat&&g.fleets.some(x=>x!==f&&x.hp>0&&x.owner!=='terran'&&dist(x,cur)<=Math.max(1,f.vision||2));if(special||threat)break;}
    if (cur.q === t.q && cur.r === t.r) break;
  }
  if (steps.length) { const from = { q: f.q, r: f.r }; f.q = cur.q; f.r = cur.r; g.fleets.filter(x=>x.embarkedOn===f.id).forEach(x=>{x.q=f.q;x.r=f.r;}); steps.forEach(t=>E.explore(g,t.q,t.r,f.vision||2)); E.computeVisible(g); E.fx(g, 'move', { id: f.id, path: [from, ...steps], owner: f.owner }); if (f.owner === 'terran') E.NewWorld.onFleetMoved(g, E.NW_HELPERS(), g.players.find(x => x.id === f.playerId), f, from); } return cur;
}

const beamKind = fid => ({ choir: 'swarm', syndicate: 'laser', helix: 'beam', leviathan: 'void' }[fid] || 'laser');
function enemyStrike(g, f, t) {
  const fid = f.owner, col = FACTIONS[fid].color;
  if (t.kind === 'colony') {
    const c = t.e, proxy = { hp: 9999, shield: 0, ev: 0, q: c.q, r: c.r, buildings: c.buildings, name: c.name };
    const r = E.strike(g, f, proxy, { targetKind: 'colony', strengthTarget: c });
    const dmg = r.hit ? r.dmg : 0; c.hp -= dmg;
    if (dmg > 0) { const guns = E.Combat.colonyTurrets(g, c).filter(x => x.operational).sort((a, b) => b.atk - a.atk);
      if (guns.length && guns[0].site) { guns[0].site.hp = Math.max(0, (guns[0].site.hp ?? guns[0].maxHp) - Math.ceil(dmg / 2));
        if (guns[0].site.hp <= 0) E.log(g, `${c.name}'s ${guns[0].label} is knocked OFFLINE by the bombardment.`, 'combat'); } }
    E.fx(g, 'attack', { from: { q: f.q, r: f.r }, to: { q: c.q, r: c.r }, dmg, hit: r.hit, crit: r.crit, owner: fid, color: col, kind: beamKind(fid), target: c.id });
    E.log(g, `${f.name} ${r.hit ? 'bombards' : 'misses'} ${c.name}${r.hit ? ' for ' + dmg : ''}.`, 'combat');
    if (c.hp > 0) { const gun = E.Combat.colonyTurrets(g, c).filter(x => x.operational && dist(f, x) <= x.range).sort((a, b) => b.atk - a.atk)[0];
      if (gun) { const back = E.counterAttack(g, gun, f, { turret: gun }); if (back && f.hp <= 0) E.killEnemy(g, f, c.ownerPid ? g.players.find(x => x.id === c.ownerPid) : null); } }
    if (c.hp > 0 && c.hp / c.maxHp < .4 && c.siege !== g.turn) { c.siege = g.turn; E.beat(g, 'siege', `${c.name} is under heavy siege. Its hull groans as ${FACTIONS[fid].name} closes in.`, 6); }
    if (c.hp <= 0) { E.colonyDestroyed(g, c); E.makeNemesis(g, f, null); }
  } else {
    const p = t.e, r = E.strike(g, f, p), pl = g.players.find(x => x.id === p.playerId);
    E.fx(g, 'attack', { from: { q: f.q, r: f.r }, to: { q: p.q, r: p.r }, dmg: r.dmg, hit: r.hit, crit: r.crit, owner: fid, color: col, kind: beamKind(fid), target: p.id });
    E.log(g, `${f.name} ${r.hit ? 'strikes' : 'misses'} ${pl ? pl.name : 'a fleet'}${r.hit ? ' for ' + r.dmg : ''}.`, 'combat');
    if (r.hit && f.nem && f.nem.grudge === p.playerId && Math.random() < .45) E.nemesisTaunt(g, f);
    if (p.hp <= 0) { E.downFleet(g, p); E.makeNemesis(g, f, pl); }
  }
}
function fleetAct(g, fid, F, f, hostile, bases) {
  if (f.stun) { f.stun = 0; return; }
  if (!hostile) return;
  const mp = f.move + (F.frenzy ? 1 : 0), t = chooseTarget(g, fid, F, f, bases);
  if (t) { if (dist(f, t) > f.range) moveToward(g, f, t, mp); }
  else if (bases.length && Math.min(...bases.map(b => dist(b, f))) > 3) moveToward(g, f, bases.sort((a, b) => dist(a, f) - dist(b, f))[0], mp);
  const inRange = playerTargets(g).filter(x => dist(f, x) <= f.range);
  if (inRange.length) { const pick2 = inRange.find(x => t && x.e === t.e) || inRange.sort((a, b) => a.e.hp - b.e.hp)[0]; enemyStrike(g, f, pick2); }
}
function factionAct(g, fid) {
  const F = g.factions[fid], bases = g.strongholds.filter(s => s.faction === fid), hostile = E.isHostile(g, fid);
  if(F?.inactive)return;
  if (!factionFleets(g, fid).length && !bases.length) return;
  // Rival fleets must be produced from their own colonies and travel physically; no free fleet spawning.
  if (hostile && fid !== 'helix' && ['hunt', 'raid'].includes(F.doctrine) && factionFleets(g, fid).length && fid !== 'leviathan') E.fx(g, 'banner', { text: `${F.name.toUpperCase()} ${F.doctrine === 'raid' ? 'RAIDS' : 'ADVANCES'}`, sub: '', color: F.color, small: true });
  if (hostile && g.turn >= 13) bases.forEach(s => {
    const adj = g.fleets.filter(x => x.owner === 'terran' && x.hp > 0 && !x.cloak && dist(x, s) <= s.range);
    if (adj.length) { const v = adj.sort((a, b) => a.hp - b.hp)[0], r = E.strike(g, { id: s.id, name: s.name, owner: fid, atk: s.atk + E.Combat.promotionRank(s.xp), q: s.q, r: s.r, range: s.range, hp: s.hp, maxHp: s.maxHp }, v); if (r.hit) E.Combat.gainCombatXp(s, v.hp <= 0 ? 8 : 2); E.fx(g, 'attack', { from: { q: s.q, r: s.r }, to: { q: v.q, r: v.r }, dmg: r.dmg, hit: r.hit, owner: fid, color: F.color, kind: 'turret', target: v.id }); E.log(g, `${s.name} fires on ${v.name}${r.hit ? ' for ' + r.dmg : ' and misses'}.`, 'combat'); if (v.hp <= 0) E.downFleet(g, v); }
  });
  factionFleets(g, fid).forEach(f => { if (hostile && g.turn < 13) { const target=chooseTarget(g,fid,F,f,bases); if(target && dist(f,target)>f.range) moveToward(g,f,target,f.move); } else fleetAct(g, fid, F, f, hostile, bases); });
  if (fid === 'leviathan') leviathanRoar(g);
  F.frenzy = 0;
}
function leviathanRoar(g) {
  factionFleets(g, 'leviathan').forEach(l => {
    const pct=l.hp/Math.max(1,l.maxHp), phase=pct<=.33?3:pct<=.66?2:1; if(l.phase!==phase){l.phase=phase; l.atk=15+(phase-1)*4; l.move=phase===3?3:2; l.maxShield=50+(phase-1)*20; l.shield=Math.min(l.maxShield,l.shield+20); E.log(g,`THE LEVIATHAN ENTERS PHASE ${phase}. Its anatomy and attack pattern change.`,'sys'); E.fx(g,'banner',{text:`LEVIATHAN · PHASE ${phase}`,sub:phase===1?'THE AWAKENING':phase===2?'THE HUNT':'THE DEVOURER',color:'#ff3b5c',doom:true}); E.beat(g,'doom',`The Void Leviathan changes form. Phase ${phase}: ${phase===1?'It tests the fleet.':phase===2?'It hunts the strongest signal.':'It tears through space itself.'}`,9); }
    l.shield = Math.min(l.maxShield, l.shield + (phase===3?10:5));
    // 12.23 Leviathan fights back: in the 12.22 replay ~180 warships
    // killed it in 4 turns with zero losses — the roar (radius 2) never
    // reached standoff attackers at range 3 and never cost a ship. Now
    // the roar reaches radius 3 for 10/14/18 by phase (shields absorb
    // half), and each cycle it makes targeted devouring strikes on the
    // weakest warships in range: 2/3/4 strikes of 32/42/52 by phase.
    // A massed armada still wins, but pays hulls for it; a smaller
    // prepared fleet of heavier ships can win with losses.
    const hit = g.fleets.filter(x => x.owner === 'terran' && x.hp > 0 && dist(x, l) <= 3), cols = g.colonies.filter(c => dist(c, l) <= 2);
    if (!hit.length && !cols.length) return;
    E.fx(g, 'roar', { q: l.q, r: l.r });
    E.log(g, 'The Void Leviathan ROARS. The sector shudders.', 'combat'); E.beat(g, 'roar', 'The Leviathan roars, and every hull in the sector rings like a struck bell.', 5);
    hit.forEach(x => { E.applyDamage(x, 6+phase*4, .5); if (x.hp <= 0) E.downFleet(g, x); });
    const strikes=phase+1, strikeDmg=22+phase*10;
    hit.filter(x=>x.hp>0&&(x.atk||0)>0).sort((a,b)=>(a.hp+a.shield)-(b.hp+b.shield)).slice(0,strikes).forEach(x=>{
      E.applyDamage(x, strikeDmg, .25);
      E.fx(g,'attack',{from:{q:l.q,r:l.r},to:{q:x.q,r:x.r},dmg:strikeDmg,hit:true,owner:'leviathan',color:'#ff3b5c',kind:'devour',target:x.id});
      E.log(g,`The Leviathan tears into ${x.name} for ${strikeDmg}${x.hp<=0?' — the ship breaks apart':''}.`,'combat');
      if(x.hp<=0)E.downFleet(g,x);
    });
    cols.slice().forEach(c => { const mitigation=(c.buildings.includes('shieldGenerator')?.45:1)*(c.buildings.includes('bastion')?.75:1); c.hp -= Math.ceil(8*mitigation); if (c.hp <= 0) E.colonyDestroyed(g, c); });
  });
}
function turrets(g) {
  /* 12.38.0 turret buildings fight as immobile units: EVERY operational
     turret (city district, frontier structure, defense platform) scans
     its own range and fires once per cycle at its doctrine's target.
     Previously only the single best gun per player city fired, rival
     cities never fired at all, and damage could be fractional. */
  const Combat = E.Combat;
  const hostileTo = (ownerPid, ownerFaction) => f => {
    if (f.hp <= 0 || f.embarkedOn || f.noncombatant || f.dormant) return false;
    if (ownerPid) return f.owner !== 'terran' ? E.isHostile(g, f.owner)
      : (f.playerId !== ownerPid && E.playerRelation(g, ownerPid, f.playerId).status === 'war');
    if (ownerFaction) return f.owner === 'terran' ? E.isHostile(g, ownerFaction)
      : (f.owner === 'leviathan');
    return false;
  };
  const fire = (rec, site, ownerPid, ownerFaction, label, color) => {
    const stats = { ...rec, range: rec.range, atk: rec.atk };
    const candidates = g.fleets.filter(f => hostileTo(ownerPid, ownerFaction)(f)
      && dist(f, rec) <= rec.range
      && (!f.cloak || rec.revealsCloak || (ownerPid && E.hasTech(g, 'countercloak', ownerPid))));
    const target = Combat.pickTurretTarget(candidates, rec, stats, rec.targeting || 'weakest');
    if (!target) return false;
    const defStr = Combat.defenseStrength(g, target, rec).strength;
    const aegis = ownerPid && E.hasTech(g, 'aegis', ownerPid) ? 1.5 : 1;
    const dmg = Math.max(1, Math.round((rec.atk + rollN(4) - 1) * Combat.turretDamageVs(stats, target)
      * Combat.strengthMultiplier(rec.atk, defStr) * aegis));
    E.applyDamage(target, dmg);
    E.fx(g, 'attack', { from: { q: rec.q, r: rec.r }, to: { q: target.q, r: target.r }, dmg, hit: true, owner: ownerFaction || 'terran', color: color || '#8df5b7', kind: 'turret', target: target.id, attackStrength: rec.atk, defenseStrength: defStr });
    E.log(g, `${label} (${rec.atk} vs defense ${defStr}) hits ${target.name} for ${dmg}${target.hp <= 0 ? ' — destroyed' : ''}.`, 'combat');
    if (site) {
      const up = Combat.gainCombatXp(site, target.hp <= 0 ? 8 : 2);
      if (target.hp <= 0) site.kills = (site.kills || 0) + 1;
      if (up.promoted) E.log(g, `${label} is promoted (rank ${up.rank}): +1 attack.`, 'combat');
    }
    if (target.hp <= 0) {
      const owner = ownerPid ? g.players.find(x => x.id === ownerPid) : null;
      if (owner) { owner.galacticStats = owner.galacticStats || {}; owner.galacticStats.defended = (owner.galacticStats.defended || 0) + 1; }
      if (target.owner === 'terran') E.downFleet(g, target); else E.killEnemy(g, target, owner);
    }
    return true;
  };
  const repair = (site, rec, ownerPid, ownerFaction, label) => {
    if (!site || site.hp >= rec.maxHp) return;
    const threat = g.fleets.some(f => hostileTo(ownerPid, ownerFaction)(f) && dist(f, rec) <= rec.range + 1);
    if (threat) return;
    const wasOffline = site.hp <= 0;
    site.hp = Math.min(rec.maxHp, site.hp + 8);
    if (wasOffline && site.hp > 0) E.log(g, `${label} is repaired and back ONLINE (${site.hp}/${rec.maxHp} HP).`, 'sys');
  };
  /* City turrets — player and rival-faction cities alike. */
  for (const c of g.colonies.slice().sort((a, b) => String(a.id).localeCompare(String(b.id)))) {
    for (const rec of Combat.colonyTurrets(g, c)) {
      const label = `${c.name}'s ${rec.label}`;
      if (rec.operational) fire(rec, rec.site, c.ownerPid, c.ownerFaction, label, c.ownerFaction ? FACTIONS[c.ownerFaction]?.color : '#63eaff');
      repair(rec.site, rec, c.ownerPid, c.ownerFaction, label);
    }
  }
  /* Frontier structures that are turret-type buildings. */
  Object.values(g.tiles).filter(t => t.structure && Combat.isTurretBuilding(t.structure.id))
    .sort((a, b) => a.q - b.q || a.r - b.r).forEach(tile => {
      const st = tile.structure, stats = Combat.turretStats(st.id, st.level || 1, st.xp || 0);
      if (!Number.isFinite(st.maxHp)) st.maxHp = stats.maxHp;
      const rec = { ...stats, q: tile.q, r: tile.r, hp: st.hp, targeting: st.targeting || 'weakest' };
      const label = `${E.BUILD[st.id]?.name || st.id} at ${tile.q},${tile.r}`;
      if (st.hp > 0) fire(rec, st, st.ownerPid, null, label, '#8df5b7');
      repair(st, rec, st.ownerPid, null, label);
    });
  /* Defense-engineer platforms. */
  Object.values(g.tiles).filter(t => t.defense)
    .sort((a, b) => a.q - b.q || a.r - b.r).forEach(tile => {
      const d = tile.defense;
      const rec = { id: 'defensePlatform', label: 'Defense Platform', q: tile.q, r: tile.r, range: d.range || 2, atk: (d.atk || 9) + Combat.promotionRank(d.xp), hp: d.hp, maxHp: d.maxHp || 65, targeting: d.targeting || 'weakest' };
      const label = `Defense Platform at ${tile.q},${tile.r}`;
      if (d.hp > 0) fire(rec, d, d.ownerPid, null, label, '#8df5b7');
      repair(d, rec, d.ownerPid, null, label);
    });
}

/* ───────────────────────────── COUNCIL (co-op votes) ───────────────────────────── */
const nearSpawn = (g, fid, type, q, r, rad, n) => { for (let i = 0; i < n; i++) { const spot = pick(freeAdj(g, q, r, rad)); if (!spot) return; const u = E.makeUnit(g, fid, type, spot.q, spot.r); g.fleets.push(u); E.fx(g, 'spawn', { q: u.q, r: u.r, owner: fid, id: u.id }); } };
const stanceUp = (g, fid, max) => { const F = g.factions[fid]; if (F.stance < max) { F.stance++; return ` ${F.name} warms to ${STANCE[F.stance]}.`; } return ''; };
const civRes = (g,k,n) => g.players.forEach(p=>{p.civ.resources[k]=Math.max(0,(p.civ.resources[k]||0)+n);});
const CFX = {
  ref_a: g => { g.players.forEach(p=>{const c=g.colonies.find(x=>x.capital&&x.ownerPid===p.id);const cap=c?5+(c.capital?2:0)+((c.buildings||[]).includes('housing')?3:0):0;if(c&&c.pop<cap)c.pop++;});civRes(g,'food',-20);civRes(g,'influence',5);E.computeTerritory(g); return 'The refugees settle in. +1 population, +5 influence, -20 food.'; },
  ref_b: g => { civRes(g,'influence',-5);civRes(g,'credits',30); return 'The convoy drifts away. +30 credits, -5 influence.'; },
  ref_c: g => { E.addResearch(g, 25);civRes(g,'influence',-8); return 'Their engineers are drafted. +25 research, -8 influence.'; },
  tri_a: g => { civRes(g,'credits',-120); return 'The tithe is paid. -120 credits.' + stanceUp(g, 'syndicate', 3); },
  tri_b: g => { const b = g.strongholds.find(s => s.faction === 'syndicate'); if (b && g.factions.syndicate.stance === 0) nearSpawn(g, 'syndicate', 'raider', b.q, b.r, 2, 2); civRes(g,'influence',4); return 'Defiance! +4 influence, but the pirates send reinforcements.'; },
  tri_c: g => { if (Math.random() < .5) { civRes(g,'credits',-40); return 'The pirates take the counteroffer. -40 credits.' + stanceUp(g, 'syndicate', 3); } civRes(g,'credits',-80); return 'The bluff fails and the pirates take more. -80 credits.'; },
  arc_a: g => { E.addResearch(g, 60); const t=' +60 research. A distant Choir signal is recorded; any hostile response must travel from its source.'; E.fx(g,'event',{kind:'ancient_signal'}); return 'The crew digs deep.' + t; },
  arc_b: g => { civRes(g,'crystals',20);civRes(g,'influence',3); return 'The archive is sealed. +20 crystals, +3 influence.'; },
  arc_c: g => { civRes(g,'credits',120); return 'Helix pays handsomely. +120 credits.' + stanceUp(g, 'helix', 3); },
  fla_a: g => { g.fleets.filter(f => f.owner === 'terran' && f.hp > 0).forEach(f => { f.shield = f.maxShield; }); civRes(g,'food',-10); return 'Shields hold. All fleet shields restored, -10 food.'; },
  fla_b: g => { civRes(g,'crystals',40); g.colonies.filter(c=>c.ownerPid).forEach(c => { c.hp = Math.max(1, c.hp - 8); }); return 'The flare is harvested. +40 crystals, colonies scorched for 8 hull.'; },
  sum_a: g => { civRes(g,'influence',-10);civRes(g,'credits',100); return 'The summit is a success. +100 credits, -10 influence.' + stanceUp(g, 'helix', 3); },
  sum_b: g => { civRes(g,'influence',2); return 'You stay home. +2 influence.'; },
  whi_a: g => { E.addResearch(g, 40); g.factions.choir.frenzy = 1; return 'The whisper teaches terrible things. +40 research, but the Choir is frenzied.'; },
  whi_b: g => { civRes(g,'alloys',-20); g.factions.choir.calmUntil = g.turn + 2; return 'Jammers hum. -20 alloys, the Choir falls quiet for two cycles.'; },
  whi_c: g => { E.rewardAll(g, 30); return 'The crew answers with a roar. Every captain gains 30 XP.'; },
  mut_a: g => { civRes(g,'credits',-80); g.fleets.filter(f => f.owner === 'terran' && f.hp > 0).forEach(f => { f.hp = Math.min(f.maxHp, f.hp + 15); }); return 'Bonuses paid. -80 credits, every fleet repairs 15 hull.'; },
  mut_b: g => { civRes(g,'influence',-6);civRes(g,'alloys',25); return 'Discipline restored. +25 alloys, -6 influence.'; }
};
const COUNCIL = [
  { tid: 'refugees', title: 'The Refugee Convoy', text: 'A battered convoy of civilians begs for shelter at Kestrel Station.', ok: () => true, options: [['Welcome them', '+1 pop at the capital, +5 influence, -20 food', 'ref_a'], ['Turn them away', '+30 credits, -5 influence', 'ref_b'], ['Press them into service', '+25 research, -8 influence', 'ref_c']] },
  { tid: 'tribute', title: 'Pirate Tribute Demand', text: 'A Syndicate envoy demands a tithe for safe passage.', ok: g => g.factions.syndicate.met && g.factions.syndicate.stance < 3, options: [['Pay the tithe', '-120 credits, Syndicate relations improve', 'tri_a'], ['Refuse', '+4 influence, raiders may reinforce', 'tri_b'], ['Haggle', '50%: cheap peace; 50%: costly failure', 'tri_c']] },
  { tid: 'archive', title: 'The Ancient Archive', text: 'Sensors find a sealed Precursor archive pulsing with old light.', ok: () => true, options: [['Dig deep', '+60 research, may wake guardians', 'arc_a'], ['Seal it', '+20 crystals, +3 influence', 'arc_b'], ['Sell it to Helix', '+120 credits, Helix relations improve', 'arc_c']] },
  { tid: 'flare', title: 'Solar Flare Warning', text: 'A star of the Reach is about to throw a deadly flare across the lanes.', ok: () => true, options: [['Brace for impact', 'Fleet shields restored, -10 food', 'fla_a'], ['Harvest the flare', '+40 crystals, colonies lose 8 hull', 'fla_b']] },
  { tid: 'summit', title: 'The Helix Trade Summit', text: 'The Helix Combine invites the Concord to a rare trade summit.', ok: g => g.factions.helix.met && g.factions.helix.stance < 4, options: [['Attend', '+100 credits, -10 influence, Helix relations improve', 'sum_a'], ['Stay home', '+2 influence', 'sum_b']] },
  { tid: 'whisper', title: 'The Hive Whispers', text: 'The Choir’s song slips into your comms, offering something that sounds like a truce.', ok: g => g.factions.choir.met, options: [['Listen', '+40 research, the Choir turns frenzied', 'whi_a'], ['Jam the signal', '-20 alloys, Choir quiet for 2 cycles', 'whi_b'], ['Broadcast defiance', 'Every captain gains 30 XP', 'whi_c']] },
  { tid: 'mutiny', title: 'Grumbling in the Ranks', text: 'Long patrols have worn the crews thin. Tempers are short.', ok: () => true, options: [['Pay bonuses', '-80 credits, fleets repair 15 hull', 'mut_a'], ['Enforce discipline', '+25 alloys, -6 influence', 'mut_b']] }
];
function maybeCouncil(g) {
  if (g.council || g.turn < 4 || g.turn - g.lastCouncil < (g.mode === 'quick' ? 3 : 5) || Math.random() > .75 || !g.players.length) return;
  const pool = COUNCIL.filter(t => t.ok(g) && !g.councilHist.slice(-2).includes(t.tid)); const t = pick(pool.length ? pool : COUNCIL.filter(x => x.ok(g)));
  g.council = { id: 'cn' + g.turn, tid: t.tid, title: t.title, text: t.text, turn: g.turn, votes: {}, options: t.options.map((o, i) => ({ id: 'abc'[i], label: o[0], desc: o[1], fx: o[2] })) };
  g.lastCouncil = g.turn; g.councilHist.push(t.tid);
  E.log(g, `COUNCIL: ${t.title}. Vote on your phones!`, 'sys'); E.fx(g, 'council', { title: t.title }); E.beat(g, 'council', `The council convenes. ${t.title}: ${t.text} The crew must vote before the cycle ends.`, 6);
}
function resolveCouncil(g) {
  const c = g.council; if (!c) return; g.council = null;
  const counts = {}; c.options.forEach(o => { counts[o.id] = 0; }); Object.values(c.votes).forEach(v => { if (counts[v] !== undefined) counts[v]++; });
  const max = Math.max(...Object.values(counts));
  if (max === 0) { E.log(g, `The council deadlocks on "${c.title}" and defers the matter.`, 'sys'); return; }
  const win = pick(c.options.filter(o => counts[o.id] === max)), res = CFX[win.fx](g) || '';
  E.log(g, `COUNCIL DECIDES: ${win.label}. ${res}`, 'sys'); E.fx(g, 'banner', { text: 'COUNCIL DECIDES', sub: win.label, color: '#ffd166', small: true });
  E.beat(g, 'council', `The crew votes to ${win.label.toLowerCase()}. ${res.split('.')[0]}.`, 5);
}

/* ───────────────────────────── DOOMSDAY ───────────────────────────── */
function doomPhase(g) {
  const left = g.doom.turn - g.turn;
  if (!g.doom.spawned && [10, 5, 3, 1].includes(left)) {
    const msgs = { 10: 'The Signal quickens. Ten cycles remain.', 5: 'THE SIGNAL SCREAMS. Five cycles until it wakes.', 3: 'The beacon’s light turns red. Three cycles.', 1: 'ONE CYCLE. Whatever sleeps beneath the wreck is stirring.' };
    E.log(g, msgs[left], 'sys'); E.beat(g, 'doomwarn', msgs[left], 7); E.fx(g, 'banner', { text: left + (left === 1 ? ' CYCLE' : ' CYCLES') + ' TO AWAKENING', sub: 'The Shattered Signal', color: '#ff647f' }); E.comms(g, 'leviathan', left <= 3 ? 'THE KEY TURNS.' : '…');
  }
  if (!g.doom.spawned && g.turn >= g.doom.turn) spawnLeviathan(g);
}
function spawnLeviathan(g) {
  const b = g.beaconPos, spot = E.pick(freeAdj(g, b.q, b.r, 2)) || b, d = DIFF[g.diff] || 1;
  const u = E.makeUnit(g, 'leviathan', 'leviathan', spot.q, spot.r); u.doom = true; u.boss = true; u.maxHp = u.hp = Math.round(u.hp * 1.35 * (0.8 + 0.2 * d)); u.shield = u.maxShield = Math.round(u.maxShield * 1.2); g.fleets.push(u); // 12.22 +35% hull: a maxed armada pays a price, a prepared fleet still kills it
  g.doom.spawned = true; g.factions.leviathan.met = true; g.factions.leviathan.doctrine = 'hunt';
  g.explored[key(spot.q, spot.r)] = 1;
  E.log(g, 'THE VOID LEVIATHAN AWAKENS AT THE SHATTERED SIGNAL.', 'sys'); E.beat(g, 'doom', 'The derelict splits like a seed. The Void Leviathan unfolds from the wreck, and turns toward the lights of your colonies.', 10);
  E.fx(g, 'doom', { q: spot.q, r: spot.r });
  E.fx(g, 'banner', { text: 'THE LEVIATHAN AWAKENS', sub: 'Unite the crew. Destroy it.', color: '#ff3b5c', doom: true });
  g.objective = 'DESTROY THE VOID LEVIATHAN. Then finish what you started.';
}

/* ───────────────────────────── DIRECTOR (deterministic fallback + applier) ───────────────────────────── */
function autoDirector(g) {
  const orders = [];
  const F = g.factions, fleetCount = fid => factionFleets(g, fid).length;
  const humanCities=g.colonies.filter(c=>c.ownerPid);const weakest=humanCities.length?humanCities.sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0]:null;
  orders.push({ faction: 'choir', doctrine: g.turn < 4 ? 'guard' : g.turn % 5 === 0 ? 'raid' : 'hunt', target: g.turn % 5 === 0 && weakest ? weakest.id : null });
  orders.push({ faction: 'syndicate', doctrine: F.syndicate.stance === 0 ? (g.turn % 2 ? 'raid' : 'hunt') : 'guard', target: weakest && g.turn % 3 === 0 ? weakest.id : null });
  orders.push({ faction: 'helix', doctrine: F.helix.stance === 0 ? 'hunt' : 'guard', target: null });
  orders.forEach(o => { if (g.factions[o.faction].met && E.isHostile(g, o.faction) && Math.random() < .3) o.say = pick(TAUNTS[o.faction]); });
  const main = orders.find(o => o.faction === 'choir');
  const headlinePool = (HEADLINES[main.doctrine] || HEADLINES.guard).filter(h => !/COLONIES/.test(h) || g.colonies.some(c => c.ownerPid)); const headline = (pick(headlinePool.length ? headlinePool : HEADLINES.guard) || HEADLINES.guard[0]).replace('{F}', 'THE CHOIR');
  const w = [['ion_storm', 3], ['windfall', 3], ['plague', g.turn > 5 ? 2 : 0], ['rebellion', g.turn > 6 ? 2 : 0], ['derelict', 3], ['reinforce', g.turn > 4 ? 3 : 0], ['signal_pulse', g.turn > 8 ? 2 : 0], ['incident', g.turn > 8 && F.helix.stance >= 2 ? 1 : 0], ['station_awakened', g.turn > 5 ? 2 : 0], ['pirate_raid', g.turn > 3 ? 2 : 0], ['ancient_signal', g.turn > 2 ? 2 : 0]];
  let event = { kind: 'none' };
  if (Math.random() < .65) { const tot = w.reduce((a, b) => a + b[1], 0); let r = Math.random() * tot; for (const [k, v] of w) { r -= v; if (r <= 0) { event = { kind: k, text: pick(EVENT_TEXT[k]), faction: k === 'incident' ? (Math.random() < .5 ? 'helix' : 'syndicate') : (Math.random() < .6 ? 'choir' : 'syndicate') }; break; } } }
  return { headline, narration: null, orders, event };
}
function runEvent(g, ev) {
  if (!ev || !EVENT_KINDS.includes(ev.kind) || ev.kind === 'none') return;
  const text = String(ev.text || pick(EVENT_TEXT[ev.kind]) || '').replace(/\s+/g, ' ').slice(0, 200);
  const note = t => { g.worldEvents.unshift({ turn: g.turn, kind: ev.kind, text: t }); g.worldEvents.length = Math.min(g.worldEvents.length, 8); E.log(g, t, 'event'); E.beat(g, 'event', t.replace(/\s*\([^)]*\)\s*$/, ''), 4); E.fx(g, 'event', { kind: ev.kind, text: t }); };
  if (ev.kind === 'ion_storm') {
    const anchors = g.fleets.filter(f => f.hp > 0).concat(g.colonies), a = pick(anchors); if (!a) return;
    const c = pick(SF.ring(a.q, a.r, 2)); if (!c) return;
    g.fleets.filter(f => f.hp > 0 && dist(f, c) <= 1 && !(g.turn < 13 && f.owner === 'terran')).forEach(f => { E.applyDamage(f, 8); if (f.hp <= 0) { if (f.owner === 'terran') E.downFleet(g, f); else E.killEnemy(g, f, null); } });
    E.fx(g, 'storm', { q: c.q, r: c.r }); note(text);
  } else if (ev.kind === 'windfall') { civRes(g,'credits',60);civRes(g,'alloys',30);note(text + ' (+60 credits, +30 alloys per civilization)'); }
  else if (ev.kind === 'plague') { civRes(g,'food',-25);note(text + ' (-25 food per civilization)'); }
  else if (ev.kind === 'rebellion') { civRes(g,'influence',-8);note(text + ' (-8 influence per civilization)'); }
  else if (ev.kind === 'derelict') {
    const spots = Object.values(g.tiles).filter(t => g.explored[key(t.q, t.r)] && ['void', 'nebula'].includes(t.t) && !t.a && !g.colonies.some(c => dist(c, t) < 2));
    const t = pick(spots); if (!t) return; t.a = 1; t.ak = pick(['cache', 'core', 'wreck', 'nursery', 'depot']); E.fx(g, 'event', { kind: 'derelict', q: t.q, r: t.r }); note(text);
  } else if (ev.kind === 'reinforce') {
    const fid = ['choir', 'syndicate', 'helix'].includes(ev.faction) && E.isHostile(g, ev.faction) ? ev.faction : 'choir';
    const bases = g.strongholds.filter(s => s.faction === fid); if (!bases.length || factionFleets(g, fid).length >= 16) return;
    const s = pick(bases), spot = pick(freeAdj(g, s.q, s.r)); if (!spot) return;
    const u = E.makeUnit(g, fid, spawnType(g, fid), spot.q, spot.r); g.fleets.push(u); E.fx(g, 'spawn', { q: u.q, r: u.r, owner: fid, id: u.id }); note(text);
  } else if (ev.kind === 'signal_pulse') { g.factions.choir.frenzy = 1; note(text); E.fx(g, 'pulse', { q: g.beaconPos.q, r: g.beaconPos.r }); }
  else if (ev.kind === 'station_awakened') {
    const spots=Object.values(g.tiles).filter(t=>['system','asteroid'].includes(t.t)&&(!t.own||t.own===ev.faction)&&!g.strongholds.some(s=>s.q===t.q&&s.r===t.r)&&!g.colonies.some(c=>c.q===t.q&&c.r===t.r)&&!g.fleets.some(f=>f.hp>0&&f.q===t.q&&f.r===t.r));
    const t=pick(spots);if(!t)return;const faction=Math.random()<.55?'syndicate':'choir';const station=E.makeStronghold(g,faction,'station',`Awakened ${faction==='syndicate'?'Raider':'Choir'} Station`,t,105,9);station.range=2;g.strongholds.push(station);const near=pick(freeAdj(g,t.q,t.r,1));if(near){const guard=E.makeUnit(g,faction,faction==='syndicate'?'corsair':'spitter',near.q,near.r);g.fleets.push(guard);}E.computeTerritory(g);E.fx(g,'bud',{q:t.q,r:t.r,faction});note(`${text} A hostile station has appeared at ${t.sys?.n||'an uncharted sector'}.`);
  } else if (ev.kind === 'pirate_raid') {
    const beacons=(g.beacons||[]).filter(b=>g.players.some(p=>p.id===b.ownerPid));const target=pick(beacons);if(target){target.hp=Math.max(0,target.hp-18);if(target.hp===0)g.beacons=g.beacons.filter(b=>b!==target);note(`${text} A frontier beacon takes 18 structural damage.`);}else{const p=pick(g.players);if(p){p.civ.resources.credits=Math.max(0,p.civ.resources.credits-25);note(`${text} -25 credits from an exposed frontier treasury.`);}else return;}
  } else if (ev.kind === 'ancient_signal') {
    const spots=Object.values(g.tiles).filter(t=>g.explored[key(t.q,t.r)]&&!t.a&&!g.colonies.some(c=>c.q===t.q&&c.r===t.r)&&['void','nebula','asteroid'].includes(t.t));const t=pick(spots);if(!t)return;t.a=1;t.ak=pick(['core','wreck','cache','depot']);note(`${text} A new anomaly has been marked at ${t.q}, ${t.r}.`);E.fx(g,'event',{kind:'ancient_signal',q:t.q,r:t.r});
  } else if (ev.kind === 'incident') {
    const fid = ev.faction === 'helix' ? 'helix' : 'syndicate', F = g.factions[fid]; if (F.stance < 2) return; F.stance--; note(`${text} ${F.name} relations drop to ${STANCE[F.stance].toUpperCase()}.`);
  }
}
function applyDirector(g, ai, use) {
  const det = autoDirector(g), d = { headline: det.headline, narration: null, orders: det.orders, event: det.event };
  if (ai) {
    if (use.narr && ai.headline) d.headline = ai.headline;
    if (use.narr && ai.narration) d.narration = ai.narration;
    if (use.enemies && ai.orders && ai.orders.length) d.orders = det.orders.map(o => ai.orders.find(x => x.faction === o.faction) || o);
    if (use.world && ai.event) d.event = ai.event;
  }
  d.orders.forEach(o => {
    const F = g.factions[o.faction]; if (!F) return;
    if (o.faction !== 'leviathan') { F.doctrine = DOCTRINES.includes(o.doctrine) ? o.doctrine : 'guard'; F.target = o.target && g.colonies.some(c => c.id === o.target) ? o.target : null; if (F.calmUntil && F.calmUntil > g.turn) { F.doctrine = 'guard'; F.target = null; } }
    if (o.say && F.met) E.comms(g, o.faction, o.say);
  });
  g.headline = String(d.headline || '').slice(0, 80) || g.headline;
  if (d.narration) E.say(g, String(d.narration).slice(0, 420), 'director');
  runEvent(g, d.event);
}

/* ───────────────────────────── TURN RESOLUTION ───────────────────────────── */
function buildRecap(g) {
  const key2 = l => /NEMESIS|WONDER|Research complete|ACHIEVEMENT|COUNCIL|TRIBUNAL|destroyed|founds|falls|AWAKENS|RISES|SLAIN/i.test(l.text) ? 2 : /hits|misses|strikes|fires|returns fire|bombards|CRITS/i.test(l.text) ? 0 : 1;
  const lines = g.log.filter(l => l.turn === g.turn && ['combat', 'sys', 'event', 'diplo', 'econ'].includes(l.kind)).sort((a, b) => key2(b) - key2(a)).slice(0, 4).map(l => l.text);
  const ranked = g.players.map(p => ({ p, s: p.t.kills * 10 + p.t.dmg / 5 + p.t.found * 30 + p.t.builds * 8 })).sort((a, b) => b.s - a.s);
  let mvp = null; if (ranked[0] && ranked[0].s > 0) { const t = ranked[0].p.t, why = []; if (t.kills) why.push(`${t.kills} kill${t.kills > 1 ? 's' : ''}`); if (t.dmg) why.push(`${t.dmg} damage`); if (t.found) why.push(`${t.found} colony`); if (t.builds) why.push(`${t.builds} build${t.builds > 1 ? 's' : ''}`); mvp = { name: ranked[0].p.name, why: why.join(' · ') }; }
  const threats = g.fleets.filter(f => f.owner !== 'terran' && !f.noncombatant && f.hp > 0 && f.owner !== 'helix' && g.colonies.some(c => dist(c, f) <= 4)).length;
  g.recap = { turn: g.turn, income: { ...(g.empire.income || {}) }, lines, mvp, threats, colonies: g.colonies.filter(c=>c.ownerPid).length, rivals: g.colonies.filter(c=>c.ownerFaction).length, id: Date.now() };
  g.players.forEach(p => { p.t = { kills: 0, dmg: 0, found: 0, builds: 0 }; });
}
function surgeWanted(g) {
  if (g.surge || g.phase !== 'play' || !g.players.length || g.turn - (g.lastSurge || 0) < 2) return null;
  const lev = g.fleets.find(f => f.owner === 'leviathan' && f.hp > 0);
  if (lev && Math.random() < .6) return 'lance';
  if (g.colonies.some(c => c.hp / c.maxHp < .4) && Math.random() < .7) return 'bulwark';
  return null;
}
function executePlayerOrders(g) {
  // Medical companies provide a passive field-treatment aura, even without a standing order.
  for (const medic of g.fleets.filter(x=>x.owner==='terran'&&x.hp>0&&!x.embarkedOn&&x.unitDesign==='medic')) {
    g.fleets.filter(x=>x!==medic&&x.owner==='terran'&&x.playerId===medic.playerId&&x.domain==='ground'&&!x.embarkedOn&&x.hp>0&&dist(x,medic)<=1).forEach(x=>{const before=x.hp;x.hp=Math.min(x.maxHp,x.hp+8);if(x.hp>before)E.fx(g,'heal',{q:x.q,r:x.r,amount:x.hp-before});});
  }
  for (const u of g.fleets.filter(x=>x.owner==='terran'&&x.hp>0&&!x.embarkedOn&&x.orders&&x.orders.mode!=='none')) {
    const o=u.orders, p=g.players.find(x=>x.id===u.playerId); if(!p) continue;
    if(o.mode==='fortify'){u.mp=0;u.orders.fortifyProgress=(u.orders.fortifyProgress||0)+1;if(u.orders.fortified)u.fort=Math.max(u.fort||0,3);if(u.orders.fortifyProgress>=2&&!u.orders.fortified){u.fort=Math.max(u.fort||0,3);u.orders.fortified=true;E.log(g,`${u.name} completes a fortified field camp. It will gain extra defense when attacked while holding this position.`,'sys');E.fx(g,'build',{q:u.q,r:u.r,name:'Fortified Camp',color:p.color});}continue;}
    if(o.mode==='paused'){ // 12.21 bounded pause; 12.22: mark the special reviewed for this unit so resume cannot re-pause on the same hex forever.
      if(g.turn-(o.pausedTurn||g.turn)>=2&&o.target){const here=g.tiles[`${u.q},${u.r}`]; if(here?.special&&!here.special.discovered){u.reviewedSpecials=u.reviewedSpecials||[]; const sk=`${u.q},${u.r}`; if(!u.reviewedSpecials.includes(sk))u.reviewedSpecials.push(sk);} u.orders={mode:o.engage?'engage':'path',target:o.target,engage:!!o.engage,targetId:o.targetId||null};E.log(g,`${u.name} resumes its route to ${o.target.q},${o.target.r} after pausing for ${o.reason||'review'}.`,'sys');
        // fall through and move this same cycle instead of waiting another turn on the special hex
        const target=o.target; if(u.q===target.q&&u.r===target.r){u.orders.mode='none';E.log(g,`${u.name} has arrived at its destination.`,'sys');} else moveToward(g,u,target,Math.max(1,u.move||1),o.engage?{special:false,threat:false}:true); u.mp=0; }
      continue; }
    if(o.mode==='alert') { u.mp=0; const threat=g.fleets.filter(x=>x.hp>0&&!x.noncombatant&&x.owner!=='terran'&&dist(x,u)<=Math.max(2,u.vision||2)).sort((a,b)=>dist(a,u)-dist(b,u))[0]; if(threat&&o.lastAlertContactId!==threat.id){o.lastAlertContactId=threat.id;o.lastAlertTurn=g.turn;E.log(g,`${u.name} holds position on ALERT: hostile contact detected ${dist(threat,u)} sectors away. Still holding on ALERT — no orders needed unless you want to engage.`,'combat');E.fx(g,'banner',{text:'UNIT ALERT',sub:`${u.name} detected ${threat.name||'a hostile contact'}. Holding position on ALERT.`,color:'#ff647f'});} continue; }
    if(o.mode==='engage'){
      // 12.24: close with the target and attack — never pause for hostile
      // contact or discovery. The captain already gave the order.
      const foe=o.targetId?g.fleets.find(x=>x.id===o.targetId&&x.hp>0):null;
      if(o.targetId&&!foe){u.orders={mode:'none',route:[]};E.log(g,`${u.name} engage target destroyed or lost. Standing by.`,'sys');u.mp=0;continue;}
      // 12.36.0: ENGAGE on a power not at war pinned the ship forever in a
      // retry loop. Clear the order with notice instead of chasing a
      // target it may never legally fire on.
      if(foe&&foe.owner!=='leviathan'&&!(foe.owner==='terran'?E.playerRelation(g,p.id,foe.playerId).status==='war':E.isHostile(g,foe.owner))){
        u.orders={mode:'none',route:[]};u.mp=0;
        E.log(g,`${u.name} ENGAGE cleared: ${foe.name} belongs to a power not at war with you. Standing by — declare war or pick a hostile target.`,'combat');
        E.fx(g,'banner',{text:'ENGAGE CLEARED',sub:`${u.name}: target not at war. Standing by.`,color:'#ffd166',small:true});
        continue;}
      const target=foe?{q:foe.q,r:foe.r}:o.target; if(!target){u.orders={mode:'none',route:[]};continue;}
      u.orders.target=target;
      if(dist(u,target)>(u.range||1)) moveToward(g,u,target,Math.max(1,u.move||1),{special:false,threat:false});
      if(foe&&foe.hp>0&&dist(u,foe)<=(u.range||1)&&(u.ap||0)>=1&&(u.atk||0)>0&&u.unitDesign!=='settler'){
        try{ E.act(g,p,'attack',{unitId:u.id,id:foe.id},{standingOrder:true}); }
        catch(e){ if(/not at war/i.test(e&&e.message||'')){u.orders={mode:'none',route:[]};E.log(g,`${u.name} ENGAGE cleared: ${foe.name} belongs to a power not at war with you. Standing by.`,'combat');}else{console.error(`[cycle ${g.turn}] ENGAGE auto-attack failed for ${u.name} -> ${foe.name}:`, e && e.message); E.log(g,`${u.name} could not fire on ${foe.name} (${e && e.message}); holding position and retrying next cycle.`,'combat');} }
      }
      u.mp=0;continue; }
    if(o.mode==='path'&&o.target){const target=o.target;const enemy=o.engage?null:g.fleets.find(x=>x.hp>0&&!x.noncombatant&&x.owner!=='terran'&&dist(x,u)<=Math.max(1,u.vision||2));const here=g.tiles[`${u.q},${u.r}`];if(enemy||(here?.special&&!here.special.discovered&&!(u.reviewedSpecials||[]).includes(`${u.q},${u.r}`))){u.orders={mode:'paused',target,engage:!!o.engage,targetId:o.targetId||null,pausedTurn:g.turn,reason:enemy?'hostile contact':'special discovery'};E.log(g,`${u.name} paused its route: ${enemy?'hostile contact in range':'special discovery requires your decision'}.`,'combat');E.fx(g,'banner',{text:enemy?'HOSTILE CONTACT':'SPECIAL DISCOVERY',sub:`${u.name} has paused and awaits orders.`,color:'#ff647f'});}else if(u.q===target.q&&u.r===target.r){u.orders.mode='none';E.log(g,`${u.name} has arrived at its destination.`,'sys');}else{moveToward(g,u,target,Math.max(1,u.move||1),o.engage?{special:true,threat:false}:true);const at=g.tiles[`${u.q},${u.r}`],threatAfter=!o.engage&&g.fleets.some(x=>x!==u&&x.hp>0&&!x.noncombatant&&x.owner!=='terran'&&dist(x,u)<=Math.max(1,u.vision||2));if(at?.special&&!at.special.discovered&&!(u.reviewedSpecials||[]).includes(`${u.q},${u.r}`)){u.orders={mode:'paused',target,engage:!!o.engage,targetId:o.targetId||null,pausedTurn:g.turn,reason:'special discovery'};E.log(g,`${u.name} reached a special discovery and is awaiting your command.`,'event');}else if(threatAfter){u.orders={mode:'paused',target,engage:!!o.engage,targetId:o.targetId||null,pausedTurn:g.turn,reason:'hostile contact'};E.log(g,`${u.name} paused its path because an enemy entered detection range. Awaiting your command.`,'combat');E.fx(g,'banner',{text:'HOSTILE CONTACT',sub:`${u.name} has paused its route.`,color:'#ff647f'});}else if(u.q===target.q&&u.r===target.r){u.orders.mode='none';E.log(g,`${u.name} has arrived at its destination.`,'sys');}}u.mp=0;continue;}
    if(o.mode==='patrol'&&Array.isArray(o.route)&&o.route.length>=2){o.patrolIndex=(o.patrolIndex||0)%o.route.length;const target=o.route[o.patrolIndex];if(u.q===target.q&&u.r===target.r)o.patrolIndex=(o.patrolIndex+1)%o.route.length;const next=o.route[o.patrolIndex],before={q:u.q,r:u.r};moveToward(g,u,next,Math.max(0,u.move||1));if(u.q===before.q&&u.r===before.r&&!(u.q===next.q&&u.r===next.r)){o.patrolIndex=(o.patrolIndex+1)%o.route.length;if(o.lastStuckTurn!==g.turn){o.lastStuckTurn=g.turn;E.log(g,`${u.name} cannot reach its patrol waypoint ${next.q},${next.r}; advancing to the next leg of its patrol.`,'sys');}}u.mp=0;}
    // AUTO EXPLORE is resolved by Expansion.tick only. A second resolver here caused scouts to move twice per cycle and skip special-discovery stops.

  }
}

/* 12.10.0 — phase isolation. One faulty subsystem (an AI faction, a storyline, a world tick) used to abort the
   whole resolution, leaving income already paid but the turn never advanced; every retry then repeated the same
   failure and double-paid production. Each phase now fails on its own, is logged, and the cycle still advances. */
function guard(g, name, fn) {
  try { return fn(); }
  catch (e) {
    if (process.env.STARFALL_STRICT) throw e;
    console.error(`[cycle ${g.turn}] phase "${name}" failed:`, e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e);
    g.faults = g.faults || []; g.faults.push({ turn: g.turn, phase: name, message: String(e && e.message || e).slice(0, 160) }); if (g.faults.length > 30) g.faults.shift();
    try { E.log(g, `Subsystem fault in ${name}; the cycle continues.`, 'sys'); } catch (_) {}
  }
}
function resolveTurn(g, aiOut, use) {
  use = use || { enemies: true, world: true, narr: true };
  // Starter protection expires after cycle 12, with the log explicitly marking the change.
  if (g.turn >= 13) { const shielded=g.fleets.filter(f=>f.owner==='terran'&&f.newCaptainShield); if(shielded.length){shielded.forEach(f=>{f.newCaptainShield=false;}); E.log(g,'FRONTIER TRAINING SHIELD DISENGAGED. Hostile weapons now inflict full damage; monitor the threat panel and withdraw damaged ships.','sys');} }
  guard(g, 'council', () => resolveCouncil(g));
  guard(g, 'production', () => produce(g));
  guard(g, 'director', () => applyDirector(g, aiOut, use));
  ['choir', 'syndicate', 'helix'].forEach(fid => guard(g, 'faction:' + fid, () => factionAct(g, fid)));
  if (g.doom.spawned) guard(g, 'faction:leviathan', () => factionAct(g, 'leviathan'));
  guard(g, 'turrets', () => turrets(g));
  g.players.forEach(p => { if(p.civ && p.civ.resources.credits >= 1500) p.tycoon = true; });
  guard(g, 'missions', () => { E.checkMissions(g); buildRecap(g); });
  g.turn++;
  if (g.opts.traitor && !g.traitor && g.turn >= 3) E.assignTraitor(g);
  if(g.traitor&&!g.traitor.exposed){if(g.turn-(g.traitor.lastSabotage||0)>=3)g.traitor.heat=Math.max(0,g.traitor.heat-1);g.traitor.evidence=Math.min(5,(g.traitor.evidence||0)+(g.traitor.lastSabotage===g.turn-1?1:0));}
  E.beat(g, 'turn', `Cycle ${g.turn} dawns over the Reach.`, 1);
  guard(g, 'doom', () => { doomPhase(g); maybeCouncil(g); });
  // reset crew for the new turn
  guard(g, 'galactic', () => Galactic.tick(g,{log:E.log,fx:E.fx,gainXp:E.gainXp,makeUnit:E.makeUnit,makeStronghold:E.makeStronghold,dist,key,neighbors:SF.neighbors,explore:E.explore,civilizationScore:E.civilizationScore}));
  guard(g, 'galaxy', () => Galaxy.tick(g,{log:E.log,fx:E.fx}));
  guard(g, 'new-world', () => E.NewWorld.tick(g, E.NW_HELPERS())); /* 12.35.0 crossing attrition + dormant-until-contact continents */
  guard(g, 'living-frontier', () => LivingFrontier.tick(g));
  const energyRecovered = new Set();
  const parasiteThreat=g.galaxy?.threatSystem?.selected?.find(t=>t.id==='stellar_parasite'&&['emerging','active','critical','cataclysmic'].includes(t.stage));
  const shieldDisruption=parasiteThreat?({emerging:1,active:2,critical:3,cataclysmic:4}[parasiteThreat.stage]||0):0;
  g.fleets.filter(f => f.owner === 'terran').forEach(f => {
    const p = g.players.find(x => x.id === f.playerId); f.cloak = 0; f.fort = (f.orders?.mode === 'fortify' && f.orders?.fortified) ? 3 : (f.fort >= 1 && f.orders?.mode === 'fortify' ? f.fort : 0); /* 12.38.0 fortified camp persists while holding (was wiped every cycle) */
    if (f.hp > 0) {
      E.refreshFleet(g, f);
      const col = g.colonies.find(c => c.q === f.q && c.r === f.r);
      f.shield = Math.min(f.maxShield, Math.max(0,f.shield + 3 + (E.hasTech(g, 'shield', f.playerId) ? 5 : 0) - shieldDisruption));
      f.hp = Math.min(f.maxHp, f.hp + E.Combat.promotionBonuses(f).repair + (E.hasTech(g, 'nano', f.playerId) ? 6 : 0) + (col && col.buildings.includes('shipyard') ? 12*(1+.25*((col.buildingLevels?.shipyard||1)-1)) : 0) + (col && f.domain === 'ground' && col.buildings.includes('barracks') ? 10*(1+.25*((col.buildingLevels?.barracks||1)-1)) : 0));
      f.mp = f.move; f.ap = 2; if (p) { if (!energyRecovered.has(p.id)) { p.energy = Math.min(p.maxEnergy, p.energy + 3); energyRecovered.add(p.id); } p.ready = false; if (p.mistrust) { f.ap = 1; p.mistrust = 0; } }
    }
  });
  g.fleets.filter(f => f.owner !== 'terran' && f.hp > 0).forEach(f => { f.shield = Math.min(f.maxShield, Math.max(0,f.shield + 2 - shieldDisruption)); });
  guard(g, 'unit-orders', () => executePlayerOrders(g));
  const helpers = { log: E.log, fx: E.fx, gainXp: E.gainXp, explore: E.explore, score: E.civilizationScore };
  guard(g, 'pacing', () => Pacing.tick(g, helpers));
  guard(g, 'personality', () => Personality.tick(g, helpers));
  guard(g, 'directives', () => Directives.tick(g, helpers));
  guard(g, 'crew', () => Crew.tick(g, helpers));
  guard(g, 'training', () => g.players.forEach(p => Training.check(g, p, helpers)));
  // Players with no surviving fleet never passed through the loop above and stayed "ready" forever.
  g.players.forEach(p => { p.ready = false; });
  guard(g, 'territory', () => { E.computeTerritory(g); E.computeVisible(g); });
  E.fx(g, 'turn', { turn: g.turn, headline: g.headline });
  guard(g, 'victory-check', () => checkEnd(g));
}
function checkEnd(g) {
  if (g.phase !== 'play') return;
  if (g.doom?.defeated && /DESTROY THE VOID LEVIATHAN/.test(g.objective||'')) g.objective = g.galaxy?.endgame?.unlocked ? 'THE LEVIATHAN IS DEAD. Research Exotic Propulsion and complete three frontier discoveries to ascend — or win by conquest, economy or diplomacy.' : 'THE LEVIATHAN IS DEAD. Complete the Descent Protocol to open the Beyond, or win by conquest, economy or diplomacy.';
  const end = (type, title, text, color) => { g.phase = type === 'defeat' ? 'defeat' : 'victory'; g.victory = { type, title, text }; E.log(g, `${title}: ${text}`, 'sys'); E.beat(g, 'end', `${title.toLowerCase()}. ${text}`, 10); E.fx(g, 'victory', { type, title, text, color }); };
  if(g.traitor&&!g.traitor.exposed&&g.traitor.objectiveComplete&&g.turn>=12){const spy=g.players.find(p=>p.id===g.traitor.pid);if(spy)return end('traitor','THE CHOIR CLAIMS A VICTORY',`${spy.name} completes the secret sabotage objective and survives undetected. The Concord's command network falls to the Choir.`,'#ff647f');}
  if (g.hasFoundedColony && !g.colonies.some(c => c.ownerPid)) { g.phase = 'defeat'; g.victory = { type: 'defeat', title: 'THE CONCORD HAS FALLEN', text: 'Every colony is lost. The Reach goes dark.' }; E.log(g, 'DEFEAT — every colony is lost.', 'sys'); E.beat(g, 'end', 'The last colony falls silent. The Reach goes dark, and the Signal keeps counting.', 10); E.fx(g, 'victory', { type: 'defeat', title: 'THE CONCORD HAS FALLEN', text: 'Every colony is lost. The Reach goes dark.', color: '#ff647f' }); return; }
  const legacyGalaxy=!g.galaxy||!!g.galaxy.legacyVictory;const gx=Galaxy.ensure(g);if(legacyGalaxy)gx.legacyVictory=true;const enabled=gx.sandbox?[]:(gx.victories||[]);
  // 12.23 victory pacing: NO victory path skips the finale.
  // 12.36.0 (Karl, Christmas playtest): the old "+15 cycles after
  // awakening" release fired Economic Dominance at exactly turn 60 in
  // standard mode (45+15) with the Leviathan alive, three campaigns
  // running. Karl's intent: build a civilization that can defend
  // itself; the Leviathan is the threat. Every victory (military,
  // economic, ascension, diplomatic, legacy supremacy) is now gated on
  // the Leviathan actually being defeated — no time-based release.
  // Trade-off, deliberate: a crew that cannot kill it must keep
  // fighting (or fall); the game no longer ends around it.
  const doomResolved=!!g.doom?.defeated;
  if(doomResolved&&g.turn>=25&&g.players.length&&enabled.length){
    const humanScores=g.players.map(p=>({p,score:E.civilizationScore(g,p.id),cities:g.colonies.filter(c=>c.ownerPid===p.id),tiles:Object.values(g.tiles).filter(t=>t.own===`player:${p.id}`).length}));
    const rivals=['choir','syndicate','helix'].map(fid=>({fid,cities:g.colonies.filter(c=>c.ownerFaction===fid),tiles:Object.values(g.tiles).filter(t=>t.own===fid).length,alive:g.fleets.some(f=>f.owner===fid&&f.hp>0)}));
    for(const h of humanScores){const p=h.p,resources=p.civ?.resources||{};let won=null;
      // 12.24 victory precedence (deliberate order): Ascension first —
      // it is the earned story ending (Descent Protocol, frontier trials,
      // Exotic Propulsion). In the 12.23 replay Ascension and Economic
      // were both ready at gate-lift and Economic fired, stealing the
      // ending the crew had built toward. Then Military, Economic,
      // Diplomatic.
      if(enabled.includes('ascension')&&p.techs?.includes('exoticdrive')&&(gx.endgame?.progress?.[p.id]||0)>=3)won=['TECHNOLOGICAL ASCENSION','Your civilization has crossed the Beyond, completed its frontier trials, and entered a new technological age.'];
      if(!won&&enabled.includes('military')&&rivals.every(r=>!r.alive&&r.cities.length===0))won=['MILITARY CONQUEST','All rival empires have been defeated or absorbed.'];
      if(!won&&enabled.includes('economic')&&(resources.credits||0)>=5000&&(resources.alloys||0)>=1200&&(resources.crystals||0)>=700&&E.civilizationScore(g,p.id)>=1500)won=['ECONOMIC DOMINANCE','Your industrial and commercial network has become the galaxy’s leading economic power.'];
      if(!won&&enabled.includes('diplomatic')){const allied=Object.values(g.playerDiplomacy||{}).filter(r=>r.status==='allied').length;const friendly=['choir','syndicate','helix'].filter(fid=>g.factions[fid]?.stance>=4).length;if(allied+friendly>=3)won=['DIPLOMATIC UNITY','A lasting galactic federation recognizes your civilization as its leading architect.'];}
      if(won)return end('victory',won[0],won[1],'#ffd166');
    }
  }
  if(doomResolved&&legacyGalaxy&&g.turn>=25&&g.players.length){const ranks=g.players.map(p=>({name:p.civ?.name||p.name,human:true,score:E.civilizationScore(g,p.id),tiles:Object.values(g.tiles).filter(t=>t.own===`player:${p.id}`).length})).concat(['choir','syndicate','helix'].map(fid=>{const cities=g.colonies.filter(c=>c.ownerFaction===fid),civ=g.factions[fid].aiCiv||{techs:[]},tiles=Object.values(g.tiles).filter(t=>t.own===fid).length;return{name:g.factions[fid].name,human:false,score:cities.reduce((n,c)=>n+(c.pop||1)*10+(c.buildings||[]).length*15+(c.capital?50:0),0)+(civ.techs||[]).length*25+tiles*2+g.fleets.filter(f=>f.owner===fid&&f.hp>0).length*10,tiles};})).sort((a,b)=>b.score-a.score);const claims=Object.values(g.tiles).filter(t=>t.own).length,lead=ranks[0],runner=ranks[1];if(lead&&lead.tiles>=Math.max(12,Math.floor(claims*.32))&&(!runner||lead.score>=runner.score*1.45))return lead.human?end('supremacy','CIVILIZATION SUPREMACY',`${lead.name} has become the largest civilization through population, technology, industry, fleets, and territorial control.`,'#ffd166'):end('defeat','CIVILIZATION SURPASSED',`${lead.name} has outgrown your civilization. The Reach now follows a rival power.`,'#ff647f');}
}

/* Compact context the LLM director sees. */
function aiContext(g) {
  const colonies = g.colonies.filter(c=>c.ownerPid).map(c => ({ id: c.id, name: c.name, pop: c.pop, hp: c.hp, maxHp: c.maxHp, capital: c.capital, q: c.q, r: c.r, owner:c.ownerPid }));
  const fac = {}; for (const fid of ['choir', 'syndicate', 'helix']) { const F = g.factions[fid]; fac[fid] = { stance: STANCE[F.stance], doctrine: F.doctrine, fleets: factionFleets(g, fid).length, strongholds: g.strongholds.filter(s => s.faction === fid).length }; }
  const economy={};for(const k of ['credits','alloys','crystals','food','influence'])economy[k]=g.players.reduce((n,p)=>n+(p.civ.resources[k]||0),0);return { turn: g.turn, turnsUntilLeviathan: Math.max(0, g.doom.turn - g.turn), leviathanAwake: g.doom.spawned, empire: { ...economy, techs:g.players.reduce((n,p)=>n+p.techs.length,0) }, colonies, rivals:g.colonies.filter(c=>c.ownerFaction).map(c=>({name:c.name,pop:c.pop,faction:c.ownerFaction})), crew: g.players.map(p => { const f = E.fleetOf(g, p); return { name: p.name, class: p.class, hp: f ? f.hp : 0, maxHp: f ? f.maxHp : 0, q: f ? f.q : null, r: f ? f.r : null, down: !f }; }), factions: fac, recent: g.log.slice(0, 6).map(l => l.text) };
}

module.exports = { turrets, surgeWanted, buildRecap, CFX, COUNCIL, maybeCouncil, resolveCouncil, resolveTurn, produce, applyDirector, autoDirector, runEvent, aiContext, checkEnd, spawnLeviathan, leviathanRoar, factionAct, executePlayerOrders, moveToward, DOCTRINES, EVENT_KINDS, TAUNTS };
