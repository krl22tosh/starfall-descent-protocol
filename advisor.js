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
    if (settler) add('found-home', 100, 'Found your first settlement', 'Your expedition needs a permanent base. Move the Settler Convoy to a suitable unoccupied star system and found a colony.', 'map', settler.id);
  } else {
    if (!p.researching) add('research', 74, 'Choose a research direction', 'Select a technology that supports your next strategic goal. Propulsion expands reach; sensors improve awareness; weapons and defense protect your investments.', 'research');
    if (!own.some(c => c.buildings.includes('shipyard'))) add('shipyard', 78, 'Build a shipyard', 'A shipyard lets your civilization commission dedicated spacecraft instead of relying only on its starting flotilla.', 'cities');
    if (!own.some(c => c.buildings.includes('lab') || c.buildings.includes('dataCenter') || c.buildings.includes('academy'))) add('science', 72, 'Expand scientific capacity', 'Research infrastructure accelerates technology and unlocks stronger units, sensors and exploration tools.', 'cities');
    if (!own.some(c => c.buildings.includes('barracks'))) add('barracks', 66, 'Establish planetary barracks', 'Barracks unlock ground-force recruitment and help protect your colonies.', 'cities');
    if ((p.civ?.resources?.food || 0) < Math.max(20, own.reduce((n,c)=>n+(c.pop||1)*2,0))) add('food', 82, 'Food reserves are low', 'Prioritize agriculture or a food-producing colony specialization before population growth stalls.', 'cities');
    if (!has('sensors') && has('carto')) add('sensors', 58, 'Improve deep-space awareness', 'Deep Space Sensor Networks reveal distant contacts and improve anomaly detection.', 'research');
  }
  // 12.10.0 near-miss nudge: a directive that is mostly done is the cheapest reward on the board.
  try { const dv = require('./directives').view(g, p); const near = dv.list.filter(x => !x.empty && !x.done && x.pct >= 60).sort((a, b) => b.pct - a.pct)[0];
    if (near) add('directive-near', 90, `Almost there: ${near.title}`, `${near.progress} of ${near.target} done. Finishing it pays out now${near.caches ? ' and recovers a salvage cache' : ''}${dv.streak ? `, and keeps your ${dv.streak}-cycle streak alive` : ''}.`, 'map');
    if (dv.caches > 0) add('cache-ready', 70, `${dv.caches} salvage cache${dv.caches === 1 ? '' : 's'} waiting`, 'Open them from the Command Directives panel. Pity timers guarantee a rare, epic and legendary on schedule.', 'map'); } catch (_) {}
  const idleCities = own.filter(c => !(c.queue && c.queue.length));
  if (idleCities.length) add('idle-city', 84, `${idleCities.length} cit${idleCities.length===1?'y has':'ies have'} nothing in production`, `${idleCities.slice(0,3).map(c=>c.name).join(', ')}${idleCities.length>3?' and more':''} could be building districts, wonders or units. Production never carries over, so an empty queue wastes the cycle.`, 'cities');
  const ready = units.filter(f => (f.mp || 0) > 0 && !['settler'].includes(f.unitDesign));
  if (ready.length) add('movement', 88, `${ready.length} unit${ready.length===1?'':'s'} still have movement`, 'Cycle through units with remaining movement and use their actions before ending the cycle.', 'map', ready[0].id);
  const enemies = g.fleets.filter(f => f.hp > 0 && f.owner !== 'terran' && (f.owner === 'leviathan' || f.owner === 'choir' || f.owner === 'syndicate' || f.owner === 'helix') && units.some(u=>Math.max(Math.abs(u.q-f.q),Math.abs(u.r-f.r),Math.abs((u.q+u.r)-(f.q+f.r)))<=3));
  if (enemies.length) add('threat', 96, 'Hostile contacts nearby', `${enemies.length} hostile contact${enemies.length===1?'':'s'} detected near your forces. Consider reinforcing, retreating damaged units or assigning an Alert order.`, 'map');
  const uncontacted = Object.values(g.factions || {}).filter(f => !f.met && f.id !== 'leviathan');
  if (uncontacted.length && units.some(u=>u.unitDesign==='scout'||u.unitDesign==='explorer')) add('contact', 45, 'Seek new diplomatic contacts', 'A dedicated scout or explorer can uncover independent powers and open new communication and trade opportunities.', 'diplomacy');
  if ((g.galaxy?.threats?.selected||[]).some(t=>['active','critical','cataclysmic'].includes(t.stage))) add('galactic-threat', 94, 'Galactic threat activity', 'A major threat is active. Review its countermeasures and consider contributing research, resources or fleets to a coalition.', 'diplomacy');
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
