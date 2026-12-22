'use strict';

function mapTiles(g) {
  const out = {};
  for (const [key, tile] of Object.entries(g.tiles || {})) {
    if (!tile) continue;
    const item = { t: tile.t };
    if (tile.sys) item.s = tile.sys;
    if (tile.own) item.o = tile.own;
    if (tile.a) item.a = tile.ak || 1;
    if (tile.rich !== undefined) item.r = tile.rich;
    if (tile.res) { item.res = tile.res; item.resStock = tile.resStock ?? 36; }
    if (tile.rushUntil >= g.turn) item.rush = true;
    if (tile.refugee) item.refugee = true;
    if (tile.hazard) item.h = tile.hazard;
    if (tile.mine) item.mine = { ...tile.mine };
    if (tile.defense) item.defense = { ...tile.defense };
    out[key] = item;
  }
  return out;
}

function fleets(g) {
  return g.fleets.filter(f => f.hp > 0).map(f => ({
    id: f.id, owner: f.owner, type: f.type, design: f.design || null,
    unitDesign: f.unitDesign || null, domain: f.domain || 'space', name: f.name,
    q: f.q, r: f.r, hp: f.hp, maxHp: f.maxHp, playerId: f.playerId || null
  }));
}

function strongholds(g) {
  return g.strongholds.map(s => ({ id: s.id, faction: s.faction, kind: s.kind, name: s.name, q: s.q, r: s.r, hp: s.hp, maxHp: s.maxHp }));
}

function roster(g) {
  return g.players.map(player => ({
    id: player.id, name: player.name, class: player.class, color: player.color,
    level: player.level, xp: player.xp, kills: player.kills, founded: player.founded,
    dmg: player.dmg, ready: !!player.ready, fleetId: player.fleetId,
    fleets: g.fleets.filter(f => f.owner === 'terran' && f.playerId === player.id).length,
    colonies: g.colonies.filter(c => c.ownerPid === player.id).length,
    territory: Object.values(g.tiles).filter(t => t.own === `player:${player.id}`).length,
    score: player.kills * 10 + player.founded * 30 + Math.round(player.dmg / 5) + player.level * 20 + (player.bonus || 0)
  }));
}

function removePlayer(g, id, E) {
  const player = g.players.find(p => p.id === id);
  if (!player) return null;
  g.players = g.players.filter(p => p.id !== id);
  g.fleets = g.fleets.filter(f => !(f.owner === 'terran' && f.playerId === id));
  for (const colony of g.colonies) {
    if (colony.ownerPid === id) {
      colony.ownerPid = null;
      colony.capital = false;
      colony.founder = 'Unclaimed';
    }
  }
  g.beacons = (g.beacons || []).filter(beacon => beacon.ownerPid !== id);
  g.tradeRoutes = (g.tradeRoutes || []).filter(route => route.ownerPid !== id);
  g.galactic = g.galactic || {};
  for (const key of ['convoys', 'expeditions', 'contracts']) {
    if (Array.isArray(g.galactic[key])) {
      g.galactic[key] = g.galactic[key].filter(item => item.ownerPid !== id && item.playerId !== id);
    }
  }
  if (g.accuse) {
    delete g.accuse[id];
    for (const [from, to] of Object.entries(g.accuse)) if (to === id) delete g.accuse[from];
  }
  if (g.traitor?.pid === id) g.traitor = null;
  if (g.playerDiplomacy) {
    for (const key of Object.keys(g.playerDiplomacy)) if (key.split('|').includes(id)) delete g.playerDiplomacy[key];
  }
  E.computeTerritory(g);
  E.computeVisible(g);
  E.log(g, `${player.name} was removed from the campaign by the Game Master.`, 'gm');
  return player;
}

module.exports = { mapTiles, fleets, strongholds, roster, removePlayer };
