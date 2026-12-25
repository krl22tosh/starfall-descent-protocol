'use strict';
/* STARFALL 12.30.0 — Civ VII Phase 2: galaxies as continents.
 *
 * The universe is the Civ world map: shaped galaxies are landmasses and the
 * deep void between them is ocean. This module owns only the deterministic
 * layout (which hex belongs to which galaxy, rim/shoal/deep-void marking,
 * silhouette masks and the fog-safe public metadata). Terrain, systems and
 * gameplay stay in engine.js/galaxy.js; crossing rules land in Phase 7.
 *
 * Grid stays 120x72 (visual plan §7): home galaxy fills the western/central
 * frame so the resting TV view reads as the home continent, two smaller
 * distant galaxies sit east across an 8+ hex deep-void lane. */
const SF = require('./public/shared');

const SHAPES = ['spiral', 'elliptical', 'ring', 'clustered', 'filament', 'irregular'];
const DISTANT_NAMES = [
  ['Verdant Reach', 'Ashen Crown'],
  ['Glass Expanse', 'Umbral Crown'],
  ['Mycelial Reach', 'Forge Crown'],
  ['Pale Expanse', 'Cinder Reach']
];
const CHARACTERS = [
  { id: 'balanced', label: 'Balanced frontier', nebula: 1, asteroid: 1, systems: 1, richness: 1 },
  { id: 'nebula-drowned', label: 'Nebula-drowned', nebula: 1.9, asteroid: .55, systems: .92, richness: 1.15 },
  { id: 'asteroid-riddled', label: 'Asteroid-riddled', nebula: .5, asteroid: 2, systems: .9, richness: 1.3 }
];

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const colOf = t => t.q + Math.floor(t.r / 2);
const tileAtCol = (c, r) => ({ q: c - Math.floor(r / 2), r });

/* Local shape score: <=1 inside the landmass, 1..1.18 rim shoals, >1.18
 * deep void. Each galaxy keeps its own silhouette grammar so the couch can
 * name a continent by shape alone (plan §1 rule 1). */
function shapeScore(gal, u, v) {
  const dx = (u - gal.cu) / gal.ru, dy = (v - gal.cv) / gal.rv;
  const rad = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
  const wobble = 1 + .05 * Math.sin(ang * 3 + gal.phase) + .03 * Math.sin(ang * 5 - gal.phase * 1.7);
  /* Shape carves INTO the bounding ellipse, never beyond it: continents
   * stay separated by a real deep-void lane on every seed. */
  let carve = 0;
  switch (gal.shape) {
    case 'ring': carve = rad < .34 ? .8 : Math.abs(rad - .68) * .55; break;
    case 'clustered': {
      const lobes = [[-.42, -.34], [.4, -.3], [-.34, .38], [.44, .34], [0, 0]];
      carve = Math.max(0, Math.min(...lobes.map(([lx, ly]) => Math.hypot(dx - lx, dy - ly))) - .34) * .8;
      break;
    }
    case 'filament': carve = Math.abs(dy - .3 * Math.sin(dx * 3.1 + gal.phase)) * .55; break;
    case 'irregular': carve = Math.max(0, .1 * Math.sin(ang * 2 + gal.phase) + .07 * Math.sin(ang * 7 - gal.phase)); break;
    case 'spiral': {
      const arm = Math.abs(Math.sin(ang - rad * 4.6 + gal.phase));
      carve = .34 * arm * clamp((rad - .25) / .75, 0, 1);
      break;
    }
    case 'elliptical':
    default: carve = 0;
  }
  return rad * wobble * (1 + carve);
}

function layout(seed, opts = {}) {
  const multi = opts.multiGalaxy !== false;
  const rnd = mulberry32((Number(seed) || 1) ^ 0x9e3779b9);
  const homeShape = SHAPES.includes(opts.shape) ? opts.shape : 'spiral';
  const rest = SHAPES.filter(s => s !== homeShape);
  const pickShape = () => rest.splice(Math.floor(rnd() * rest.length), 1)[0];
  /* 12.35.0 Phase 7: the two distant continents are canonical places
   * (plan §10), not rolled names — galaxy 1 is always the nebula-drowned
   * Verdant Reach (teal-green), galaxy 2 always the asteroid-riddled
   * Ashen Crown (amber-rust). Shape/phase still vary by seed. */
  const galaxies = multi ? [
    { id: 0, role: 'home', name: opts.homeName || 'The Reach', shape: homeShape, hue: 190, character: CHARACTERS[0], cu: .37, cv: .5, ru: .335, rv: .47, phase: rnd() * 6.28 },
    { id: 1, role: 'distant', name: 'The Verdant Reach', shape: pickShape(), hue: 152, character: CHARACTERS[1], cu: .90, cv: .21, ru: .11, rv: .215, phase: rnd() * 6.28 },
    { id: 2, role: 'distant', name: 'The Ashen Crown', shape: pickShape(), hue: 32, character: CHARACTERS[2], cu: .895, cv: .79, ru: .115, rv: .22, phase: rnd() * 6.28 }
  ] : [
    { id: 0, role: 'home', name: opts.homeName || 'The Reach', shape: homeShape, hue: 190, character: CHARACTERS[0], cu: .5, cv: .5, ru: .62, rv: .62, phase: 0 }
  ];

  /* Assign every hex: galaxy id, or -1 deep void with an optional shoal
   * owner (rim shallows a crossing can stage from, plan §7). */
  const assign = new Map();
  for (const t of SF.allTiles()) {
    const u = colOf(t) / (SF.W - 1), v = t.r / (SF.H - 1);
    if (!multi) { assign.set(SF.key(t.q, t.r), { gal: 0, score: 0 }); continue; }
    let best = null, bestScore = Infinity;
    for (const gal of galaxies) {
      const s = shapeScore(gal, u, v);
      if (s < bestScore) { bestScore = s; best = gal; }
    }
    if (bestScore <= 1) assign.set(SF.key(t.q, t.r), { gal: best.id, score: bestScore, rim: bestScore > .84 });
    else if (bestScore <= 1.09) assign.set(SF.key(t.q, t.r), { gal: -1, score: bestScore, shoal: best.id });
    else assign.set(SF.key(t.q, t.r), { gal: -1, score: bestScore });
  }

  for (const gal of galaxies) {
    const tiles = SF.allTiles().filter(t => assign.get(SF.key(t.q, t.r)).gal === gal.id);
    gal.tileCount = tiles.length;
    const cols = tiles.map(colOf), rows = tiles.map(t => t.r);
    gal.bounds = tiles.length ? {
      minCol: Math.min(...cols), maxCol: Math.max(...cols),
      minRow: Math.min(...rows), maxRow: Math.max(...rows)
    } : { minCol: 0, maxCol: 0, minRow: 0, maxRow: 0 };
    gal.centre = tileAtCol(Math.round(gal.cu * (SF.W - 1)), Math.round(gal.cv * (SF.H - 1)));
    gal.radius = Math.round(Math.max(gal.ru * SF.W, gal.rv * SF.H));
    gal.mask = silhouetteMask(assign, gal.id);
    gal.dormant = gal.role === 'distant';
    gal.discovered = gal.role === 'home';
  }
  return { multi, galaxies, assign };
}

/* Coarse 40x24 silhouette: one char per 3x3 hex block, majority galaxy.
 * ~1 KB per galaxy — the universe-altitude LOD layer (plan §6) and the only
 * distant-galaxy geometry that may ship to clients, and only once discovered. */
const MASK_W = 40, MASK_H = 24;
function silhouetteMask(assign, galId) {
  const rows = [];
  for (let my = 0; my < MASK_H; my++) {
    let row = '';
    for (let mx = 0; mx < MASK_W; mx++) {
      let inside = 0, total = 0;
      for (let r = my * 3; r < Math.min(SF.H, my * 3 + 3); r++) {
        for (let c = mx * 3; c < Math.min(SF.W, mx * 3 + 3); c++) {
          const t = tileAtCol(c, r), a = assign.get(SF.key(t.q, t.r));
          total++; if (a && a.gal === galId) inside++;
        }
      }
      row += inside * 2 >= total && inside > 0 ? '#' : inside > 0 ? '+' : '.';
    }
    rows.push(row);
  }
  return rows;
}

/* Stamp layout onto generated tiles. Deep-void hexes are ocean: no systems,
 * no anomalies, no territory — terrain generators must respect gal/deepVoid. */
function stampTiles(tiles, lay) {
  for (const k in tiles) {
    const t = tiles[k], a = lay.assign.get(k);
    if (!a) { t.gal = 0; continue; }
    t.gal = a.gal;
    if (a.gal < 0) { t.deepVoid = true; if (a.shoal != null) t.shoal = a.shoal; else delete t.shoal; }
    else { delete t.deepVoid; delete t.shoal; if (a.rim) t.rim = true; else delete t.rim; }
  }
  return tiles;
}

function metadata(lay) {
  return {
    multi: !!lay.multi,
    galaxies: lay.galaxies.map(g => ({
      id: g.id, role: g.role, name: g.name, shape: g.shape, hue: g.hue,
      character: g.character.id, characterLabel: g.character.label,
      centre: g.centre, radius: g.radius, bounds: g.bounds,
      tileCount: g.tileCount, mask: g.mask, dormant: !!g.dormant,
      discovered: !!g.discovered
    }))
  };
}

/* Old saves (pre-12.30, no universeMap): single-galaxy universe, every hex
 * home. Never re-carve a live campaign into continents (plan Phase 2). */
function legacyUniverse(g) {
  const lay = layout(g.seed || 1, { multiGalaxy: false, homeName: g.name || 'The Reach' });
  for (const k in g.tiles || {}) {
    const t = g.tiles[k];
    if (t.gal == null) t.gal = 0;
    delete t.deepVoid; delete t.shoal; delete t.rim;
  }
  return metadata(lay);
}

function ensureUniverse(g, opts = {}) {
  if (!g.universeMap || !Array.isArray(g.universeMap.galaxies) || !g.universeMap.galaxies.length) {
    g.universeMap = opts.fresh ? metadata(layout(g.seed || 1, opts)) : legacyUniverse(g);
  }
  return g.universeMap;
}

/* Fog-safe public metadata: home galaxy in full; a distant galaxy ships
 * only centre/radius/hue as an unresolved-signal smudge until a captain has
 * actually explored one of its hexes — then name + silhouette, still no
 * per-tile detail (plan §7 spoiler + payload control). */
function publicUniverse(g) {
  const um = ensureUniverse(g);
  const exploredGal = new Set([0]);
  for (const k in g.explored || {}) {
    const t = g.tiles && g.tiles[k];
    if (t && t.gal > 0) exploredGal.add(t.gal);
  }
  for (const f of g.fleets || []) {
    const t = g.tiles && g.tiles[SF.key(f.q, f.r)];
    if (f.owner === 'terran' && t && t.gal > 0) exploredGal.add(t.gal);
  }
  return {
    multi: !!um.multi,
    galaxies: um.galaxies.map(gal => {
      const discovered = gal.role === 'home' || exploredGal.has(gal.id);
      if (!discovered) {
        return {
          id: gal.id, role: gal.role, discovered: false, dormant: true,
          label: 'UNRESOLVED GALACTIC SIGNAL', hue: gal.hue,
          centre: gal.centre, radius: gal.radius
        };
      }
      return { ...gal, discovered: true };
    })
  };
}

/* LOD altitude from effective hex size in device px (plan §6). Shared rule
 * so TV, phone and tests agree: <8 silhouette, 8-18 galaxy, >18 action. */
function lodFor(effHexPx) {
  if (!Number.isFinite(effHexPx) || effHexPx < 8) return 'universe';
  if (effHexPx <= 18) return 'galaxy';
  return 'action';
}

module.exports = {
  SHAPES, CHARACTERS, MASK_W, MASK_H,
  layout, stampTiles, metadata, legacyUniverse, ensureUniverse,
  publicUniverse, silhouetteMask, shapeScore, lodFor, colOf, tileAtCol
};
