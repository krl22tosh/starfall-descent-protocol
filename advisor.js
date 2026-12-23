'use strict';
// Deterministic, rules-aware captain advisor. It never changes game state.
function recommend(g, p) {
  if (!g || !p) return [];
  const out = [];
  const own = g.colonies.filter(c => c.ownerPid === p.id);
  const units = g.fleets.filter(f => f.owner === 'terran' && f.playerId === p.id && f.hp > 0);
  const has = id => (p.techs || []).includes(id);
  const add = (id, priority, title, body, tab = 'map', unitId = null) => out.push({ id, priority, title, body, tab, unitId });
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
    if (!own.some(c => c.buildings.includes('shipyard'))) add('shipyard', 78, 'Build a shipyard', 'A shipyard lets your civilization commission dedicated spacecraft instead of relying only on its starting flotilla.', 'cities');
    if (!own.some(c => c.buildings.includes('lab') || c.buildings.includes('dataCenter') || c.buildings.includes('academy'))) add('science', 72, 'Expand scientific capacity', 'Research infrastructure accelerates technology and unlocks stronger units, sensors and exploration tools.', 'cities');
    if (!own.some(c => c.buildings.includes('barracks'))) add('barracks', 66, 'Establish planetary barracks', 'Barracks unlock ground-force recruitment and help protect your colonies.', 'cities');
    if ((p.civ?.resources?.food || 0) < Math.max(40, own.reduce((n,c)=>n+(c.pop||1)*6,0)) || (!own.some(c=>c.buildings.includes('farm')||c.buildings.includes('biosphere')) && (p.civ?.resources?.food || 0) < 90)) add('food', 82, 'Food reserves are low', 'Prioritize agriculture or a food-producing colony specialization before population growth stalls.', 'cities');
    if (!has('sensors') && has('carto')) add('sensors', 58, 'Improve deep-space awareness', 'Deep Space Sensor Networks reveal distant contacts and improve anomaly detection.', 'research');
  }
  // 12.10.0 near-miss nudge: a directive that is mostly done is the cheapest reward on the board.
  try { const dv = require('./directives').view(g, p); const near = dv.list.filter(x => !x.empty && !x.done && x.pct >= 60).sort((a, b) => b.pct - a.pct)[0];
    if (near) add('directive-near', 90, `Almost there: ${near.title}`, `${near.progress} of ${near.target} done. Finishing it pays out now${near.caches ? ' and recovers a salvage cache' : ''}${dv.streak ? `, and keeps your ${dv.streak}-cycle streak alive` : ''}.`, 'map');
    if (dv.caches > 0) add('cache-ready', 70, `${dv.caches} salvage cache${dv.caches === 1 ? '' : 's'} waiting`, 'Open them from the Command Directives panel. Pity timers guarantee a rare, epic and legendary on schedule.', 'map'); } catch (_) {}
  const idleCities = own.filter(c => !(c.queue && c.queue.length));
  if (idleCities.length) add('idle-city', 84, `${idleCities.length} cit${idleCities.length===1?'y has':'ies have'} nothing in production`, `${idleCities.slice(0,3).map(c=>c.name).join(', ')}${idleCities.length>3?' and more':''} could be building districts, wonders or units. Production never carries over, so an empty queue wastes the cycle.`, 'cities');
  const ready = units.filter(f => (f.mp || 0) > 0 && !['settler'].includes(f.unitDesign) && !['auto_explore','fortify','alert','patrol','path','paused'].includes(f.orders?.mode)); // 12.21 standing orders persist — never nag to re-issue them
  if (ready.length) add('movement', 88, `${ready.length} unit${ready.length===1?'':'s'} still have movement`, 'Cycle through units with remaining movement and use their actions before ending the cycle.', 'map', ready[0].id);
  const paused = units.filter(f => f.orders?.mode === 'paused');
  if (paused.length) add('paused-route', 97, `${paused[0].name} paused its route`, `It stopped for ${paused[0].orders.reason || 'review'} and will resume automatically within two cycles. Issue new orders now if you want it to do something else${paused[0].unitDesign === 'settler' ? ' — a settler that never resumes never founds' : ''}.`, 'map', paused[0].id);
  if ((p.fleetUpkeep?.excess || 0) > 0) add('fleet-upkeep', 80, 'Fleet upkeep is biting', `${p.fleetUpkeep.warships} warships against a ${p.fleetUpkeep.allowance}-ship allowance costs ${p.fleetUpkeep.credits} credits and ${p.fleetUpkeep.alloys} alloys every cycle. Grow colonies and population to raise the allowance, or scrap hulls you do not need.`, 'cities');
  const enemies = g.fleets.filter(f => f.hp > 0 && f.owner !== 'terran' && (f.owner === 'leviathan' || f.owner === 'choir' || f.owner === 'syndicate' || f.owner === 'helix') && units.some(u=>Math.max(Math.abs(u.q-f.q),Math.abs(u.r-f.r),Math.abs((u.q+u.r)-(f.q+f.r)))<=3));
  if (enemies.length) add('threat', 96, 'Hostile contacts nearby', `${enemies.length} hostile contact${enemies.length===1?'':'s'} detected near your forces. Consider reinforcing, retreating damaged units or assigning an Alert order.`, 'map');
  const uncontacted = Object.values(g.factions || {}).filter(f => !f.met && f.id !== 'leviathan');
  if (uncontacted.length && units.some(u=>u.unitDesign==='scout'||u.unitDesign==='explorer')) add('contact', 45, 'Seek new diplomatic contacts', 'A dedicated scout or explorer can uncover independent powers and open new communication and trade opportunities.', 'diplomacy');
  if ((g.galaxy?.threats?.selected||[]).some(t=>['active','critical','cataclysmic'].includes(t.stage))) add('galactic-threat', 94, 'Galactic threat activity', 'A major threat is active and will strike a colony every few cycles. Defense Grids halve the damage and warships stationed nearby cut it further — defend expansions, and contribute to countermeasures to end it.', 'diplomacy');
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
module.exports = { recommend, readiness };
