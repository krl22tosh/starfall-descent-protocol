/* STARFALL 12.32.0 — Civ VII Phase 4: cities sprawl art (Phase 1 module).
   One home for palette, seeded hash, colour tables and ship path tables so
   TV, phone and the 3D overlay stop drifting apart (visual plan §5/§8).
   tv.js and play.js both draw cities from it (Phase 4 parity). Everything is
   procedural, seeded by hash(q,r) so art is stable frame-to-frame and
   identical on every surface. No assets, no downloads. */
(() => {
  'use strict';

  /* Seeded hash: same (a,b) -> same [0,1) on every device, every frame. */
  const hash = (a, b) => {
    let h = (a * 374761393 + b * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  const PALETTE = {
    voidDeep: '#02050d', voidMid: '#050c1b', voidLift: '#0b1d36',
    instrument: '#63eaff', warning: '#ffd166', danger: '#ff647f',
    good: '#6cf0bc', text: '#e9f7ff', muted: '#91b6ca'
  };

  /* Faction colours + glyphs (ownership language, reserved for entities). */
  const FC = { terran: '#63eaff', refugees: '#ffd166', choir: '#d36bff', syndicate: '#ff9a3d', helix: '#6cf0bc', leviathan: '#ff3b5c' };
  const GLYPH = { choir: '◈', syndicate: '⬟', helix: '⬢', leviathan: '✹' };

  /* Player colours: standard set + Okabe–Ito colour-blind-safe set. */
  const PCOL_STD = ['#00B7E8', '#E69F00', '#009E73', '#CC79A7', '#0072B2', '#D55E00'];
  const PCOL_CB = ['#E69F00', '#56B4E9', '#009E73', '#F0E442', '#0072B2', '#CC79A7'];
  /* 3D-overlay player ring colours (brighter, read over dimmed stage). */
  const PCOL_3D = ['#63eaff', '#ffd166', '#8ef0a0', '#ff8fb1', '#b28bff', '#ffa95c'];

  /* Planet kinds: [lit, dark] pair for the 2D diorama disc… */
  const KCOL = {
    rocky: ['#e0b184', '#7a4f33'], ocean: ['#78c2ff', '#1a4f8f'],
    ice: ['#e8fbff', '#6aa6c9'], gas: ['#ffd29a', '#a5622a'],
    ruins: ['#d9b8ff', '#4a2c7a'], forge: ['#ffb070', '#8f2410'],
    beacon: ['#ff8a9b', '#5b1020']
  };
  /* …and the flat sphere colour the 3D overlay uses for the same kind. */
  const PLANET_3D = { rocky: '#bd895d', ocean: '#318dc3', ice: '#b8e9f5', gas: '#c68a4e', ruins: '#9c78bd', forge: '#c65d32', beacon: '#ce687e' };

  /* Terrain: 2D hex fill (translucent, over backdrop) + 3D prism colour. */
  const TILE_FILL = {
    void: 'rgba(22,58,96,.62)', nebula: 'rgba(86,52,140,.5)',
    asteroid: 'rgba(38,48,66,.7)', hole: 'rgba(0,0,6,.92)',
    system: 'rgba(20,50,82,.62)', beacon: 'rgba(60,14,28,.7)',
    unseen: 'rgba(3,7,16,.78)'
  };
  const TILE_3D = { void: '#18344d', nebula: '#67468f', asteroid: '#566574', hole: '#241b46', system: '#315e82', beacon: '#8a3448' };

  /* District/building colours (city sprawl, Phase 4 builds on these). */
  const BUILDING = {
    lab: '#9b7cff', dataCenter: '#8a6cff', foundry: '#f08a38', farm: '#56c98b', shipyard: '#55bfe8',
    defense: '#ee667d', barracks: '#c4a36b', academy: '#d9b56d', market: '#64c8ad',
    refinery: '#df8c4d', biosphere: '#70d89c', housing: '#76b8e8',
    powerStation: '#f0cf67', orbitalWorks: '#8cb7d8', precursor_archive: '#b58cff',
    bastion: '#d98a7a', battery: '#ff8a6b', sensorArray: '#7ae0ff',
    tradeHub: '#ffd166', shieldDome: '#8fd8ff', shieldGenerator: '#8fd8ff',
    embassy: '#e8d9a8', consulate: '#d8c898', diplomaticQuarter: '#f0e0b0',
    commsHub: '#7affd8', intelligence: '#b58cff', heavyTurret: '#ff7a5c',
    flakBattery: '#ffb36b', antiCapital: '#ff5c7a', antiCloak: '#7ae0ff',
    bunker: '#b8a888', commandFortress: '#e8b36b', researchOutpost: '#9b7cff',
    agricultureDome: '#70d89c', extractor: '#ffd166', sensorOutpost: '#7ae0ff',
    commsRelay: '#7affd8', forge: '#ffb36b', observatory: '#b58cff',
    citadel: '#ff8a9b', concord: '#ffd166', warpgate: '#63eaff'
  };

  /* Ship silhouette path tables (unit-space polygons, nose +x). Phase 5
     replaces these with the silhouette-first set; the table lives here so
     TV and phone share one definition from now on. */
  const SHIPS = {
    Vanguard: [[1, 0], [-.7, .75], [-.35, 0], [-.7, -.75]],
    Scout: [[1.2, 0], [-.6, .38], [-.3, 0], [-.6, -.38]],
    Medic: [[.8, 0], [.2, .55], [-.7, .55], [-.5, 0], [-.7, -.55], [.2, -.55]],
    Technician: [[1, 0], [0, .6], [-.8, .25], [-.8, -.25], [0, -.6]],
    Psion: [[1, 0], [0, .7], [-.8, 0], [0, -.7]],
    Infiltrator: [[1.1, 0], [-.2, .35], [-.8, .6], [-.5, 0], [-.8, -.6], [-.2, -.35]],
    gunboat: [[1.15, 0], [.1, .35], [-.25, .2], [-.7, .55], [-.55, 0], [-.7, -.55], [-.25, -.2], [.1, -.35]],
    frigate: [[1.1, 0], [.3, .5], [-.25, .25], [-.7, .45], [-.55, 0], [-.7, -.45], [-.25, -.25], [.3, -.5]],
    destroyer: [[1.25, 0], [.4, .45], [.05, .15], [-.65, .5], [-.9, 0], [-.65, -.5], [.05, -.15], [.4, -.45]],
    cruiser: [[.95, 0], [.45, .6], [-.1, .38], [-.65, .6], [-.9, 0], [-.65, -.6], [-.1, -.38], [.45, -.6]]
  };

  /* Quality budgets (visual plan §4 hard ceilings). Index = qLevel
     0 LOW / 1 MEDIUM / 2 HIGH. One table every renderer reads. */
  const QUALITY = [
    { name: 'LOW', glow: 0, parts: .25, cap: 140, fancy: false, statViewThrottle: 1.0, dprBudget: 1.4e6, labelCap: 18, nebulaPuffs: 2, ridgeRocks: 5, driftPx: 0, breathe: 0, moons: 1, layeredBake: false, cityLights: 6, cityTraffic: 0 },
    { name: 'MEDIUM', glow: .5, parts: .6, cap: 320, fancy: true, statViewThrottle: .8, dprBudget: 4.2e6, labelCap: 34, nebulaPuffs: 3, ridgeRocks: 7, driftPx: 3, breathe: .15, moons: 2, layeredBake: true, cityLights: 14, cityTraffic: 3 },
    { name: 'HIGH', glow: 1, parts: 1, cap: 700, fancy: true, statViewThrottle: .35, dprBudget: 8.3e6, labelCap: 56, nebulaPuffs: 3, ridgeRocks: 9, driftPx: 4, breathe: .15, moons: 2, layeredBake: true, cityLights: 26, cityTraffic: 6 }
  ];

  /* '#rgb'/'#rrggbb' + 2-hex alpha suffix; non-hex colours pass through. */
  const withHexAlpha = (color, alpha) => {
    const value = String(color || '#ffffff').trim();
    const shortHex = /^#([0-9a-f]{3})$/i.exec(value);
    if (shortHex) return '#' + shortHex[1].split('').map(ch => ch + ch).join('') + alpha;
    if (/^#[0-9a-f]{6}$/i.test(value)) return value + alpha;
    return value;
  };

  /* '#rrggbb' -> [r,g,b] in 0..1 (WebGL vertex colours). */
  const rgb = value => {
    const s = String(value || '#70cfff').replace('#', '');
    const n = parseInt(s.length === 3 ? s.split('').map(x => x + x).join('') : s.slice(0, 6), 16);
    return Number.isFinite(n) ? [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] : [.35, .75, 1];
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const shade = (c, k) => '#' + rgb(c).map(v => Math.round(clamp(v * k, 0, 1) * 255).toString(16).padStart(2, '0')).join('');

  /* Pointy-top hex path on any 2D context. */
  function hexPath(g, x, y, s) {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 180 * (60 * i - 30);
      g[i ? 'lineTo' : 'moveTo'](x + s * Math.cos(a), y + s * Math.sin(a));
    }
    g.closePath();
  }


  /* ── 12.31.0 Phase 3 terrain diorama (plan §6 LOD / §8 art) ──────────
     Pure seeded helpers: tv.js bakes with them, tests assert them, phone
     parity (Phase 8) reuses them. No per-frame allocation in tv.js beyond
     these small bake-time arrays; breathing/drift are layer alpha/offset. */

  /* Hex chart lines: faint at universe/galaxy altitude, gone at action
     altitude where terrain must feel continuous (eff = size*cam.z px). */
  const hexLineAlpha = effPx => {
    const e = Number(effPx);
    if (!Number.isFinite(e) || e <= 8) return .26;
    if (e >= 30) return 0;
    if (e <= 18) return .26 - (e - 8) / 10 * .12;      // .26 -> .14
    return .14 * (1 - (e - 18) / 12);                    // .14 -> 0
  };

  /* Galaxy hue -> backdrop/nebula tint. Galaxy tint lives in terrain and
     backdrop only; player colours stay reserved for ownership (§8). */
  function galaxyTint(hue) {
    const h = ((Number(hue) || 190) % 360 + 360) % 360;
    const c = .72, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = .5 - c / 2;
    const seg = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h / 60) % 6];
    const vec = seg.map(v => clamp(v + m, 0, 1));
    return { hue: h, vec, css: `hsl(${h},85%,62%)`,
      rgba: a => `hsla(${h},85%,62%,${a})`,
      rgba2: a => `hsla(${(h + 55) % 360},85%,68%,${a})` };
  }

  /* Nebula = weather: seeded puffs centred on the hex but radius > hex, so
     clusters bleed across edges and read as terrain, not tiles. Offsets in
     hex-size units; alpha falls off in the radial gradient tv.js bakes. */
  function nebulaPuffs(q, r, hue, count) {
    const n = Math.max(1, Math.min(3, count || 3)), tint = galaxyTint(hue == null ? 285 : hue);
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = hash(q + i * 3, r * 7 - i) * 6.283, d = .42 * hash(r - i, q + i * 5);
      out.push({ dx: Math.cos(a) * d, dy: Math.sin(a) * d * .72,
        rad: .88 + hash(q - i, r + i * 11) * .38,           // > inradius: bleeds
        color: i % 2 ? tint.rgba2(.30) : tint.rgba(.34) });
    }
    return out;
  }

  /* Asteroid belt = rocky ridge: rocks along a seeded spine through the hex
     (spineAngle from belt neighbours when tv.js knows them), shaded with a
     rim-light side. Positions in hex-size units along/across the spine. */
  function ridgeRocks(q, r, spineAngle, count) {
    const n = Math.max(3, Math.min(9, count || 7));
    const ang = Number.isFinite(spineAngle) ? spineAngle : hash(q, r * 3) * Math.PI;
    const out = [];
    for (let i = 0; i < n; i++) {
      const u = n === 1 ? 0 : -0.88 + 1.76 * i / (n - 1);   // along spine
      out.push({ u: u + (hash(q + i, r) - .5) * .14,
        v: (hash(r + i, q * 5) - .5) * .34,                  // across spine
        rad: .07 + hash(i + 3, q + r) * .085,
        shade: 118 + Math.floor(hash(i, q) * 82), seed: hash(q * 3 + i, r + i) });
    }
    return { angle: ang, rocks: out };
  }

  /* Star system depth: richer systems literally look bigger; 1-2 elliptical
     orbits (moons/planets) + a parallax factor vs the terrain bake. */
  function systemDepth(q, r, rich, kind) {
    const rr = clamp(Number(rich) || 2, 0, 5);
    const planetScale = .82 + rr * .11;                       // .82 .. 1.37
    const tilt = -.42 + hash(q, r) * .3;
    const orbits = [{ rx: .52, ry: .22, tilt, speed: .5 + hash(q, r) * .5,
      phase: hash(r, q) * 6.283, moonR: .045 }];
    if (rr >= 3 || kind === 'gas') orbits.push({ rx: .74, ry: .31, tilt,
      speed: .28 + hash(r * 3, q) * .3, phase: hash(q * 7, r) * 6.283, moonR: .034 });
    return { planetScale, orbits, parallax: .012 };
  }

  /* Territory breathing: ~4 s period, ±15% alpha, quality-gated amplitude,
     contested edges pulse faster. Reduced motion / LOW = steady 1. */
  function borderBreath(t, opts) {
    const o = opts || {}, amp = o.reduced ? 0 : clamp(Number(o.amplitude) || 0, 0, .2);
    if (!amp) return 1;
    const period = o.contested ? 1.6 : 4;
    return clamp(1 - amp * (.5 - .5 * Math.sin((Number(t) || 0) * 6.283 / period)), 0, 1); // alpha in [1-amp, 1]
  }

  /* Nebula drift: baked-layer offset oscillation only (±2-4 px, ~30 s).
     Reduced motion / LOW (driftPx 0) = no offset. */
  function driftOffset(t, opts) {
    const o = opts || {}, px = o.reduced ? 0 : clamp(Number(o.driftPx) || 0, 0, 4);
    if (!px) return { x: 0, y: 0 };
    const w = (Number(t) || 0) * 6.283 / 30;
    return { x: Math.sin(w) * px, y: Math.cos(w * .83) * px * .62 };
  }

  /* Fog edge softening: unseen hexes beside seen space feather in instead
     of a hard board edge. edge = seen-neighbour fraction 0..1. */
  const fogAlpha = edge => .4 - clamp(Number(edge) || 0, 0, 1) * .16; // deep fog stays the legacy .4

  /* Deep void: sparse cold stars, no hex strokes (§8). Deterministic. */
  function voidStar(q, r) {
    const h = hash(q * 13, r * 17);
    if (h <= .9) return null;
    return { dx: (hash(q, r * 3) - .5) * 1.1, dy: (hash(r, q * 3) - .5) * 1.1,
      rad: .012 + hash(q + r, q - r) * .02, alpha: .3 + h * .45 };
  }

  /* Black hole / hazard shape language: danger reads by shape, not colour
     alone — accretion disc + lensing ring; hazards get a storm band. */
  function blackHoleArt(q, r) {
    return { tilt: -.5 + hash(q, r) * .24, coreR: .32, lensR: .58,
      rings: [.5, .66, .84].map((rad, i) => ({ rad, width: .075 - i * .018,
        alpha: .8 - i * .2, arc: 4.2 - i * .5, phase: hash(q + i, r) * 6.283 })) };
  }
  const HAZARD = {
    ion: { color: '#73eaff', symbol: 'ϟ' }, debris: { color: '#ffc66d', symbol: '!' },
    radiation: { color: '#9df27b', symbol: '☢' }, shear: { color: '#ce9bff', symbol: '↯' }
  };
  const hazardArt = kind => HAZARD[kind] || { color: '#ff9b73', symbol: '!' };

  /* Territory wash: ~22% fill, capital core brighter (§8 two-pass border). */
  const territoryWash = capital => capital ? '3d' : '38'; // hex alpha suffix


  /* ── 12.32.0 Phase 4 cities sprawl (plan §8) ─────────────────────────
     Tier 1-6 rendering from real buildingSites/districts. Static district
     silhouettes + sprawl filler + light fields are baked (TV buildStatic,
     phone map pass); only twinkling lights / traffic specks are live and
     quality-gated. Same draw functions on TV and phone = planner parity. */

  /* District silhouette families: role readable by shape alone (§8).
     spire=science, stacks=industry, dome=food/habitat, gantry=trade/yard,
     turret=defense, ring=orbital, archive=precursor/diplomacy, civic=admin. */
  const DISTRICT_KIND = {
    lab: 'spire', dataCenter: 'spire', academy: 'spire', sensorArray: 'spire',
    sensorOutpost: 'spire', researchOutpost: 'spire', intelligence: 'spire',
    antiCloak: 'spire', observatory: 'spire',
    foundry: 'stacks', refinery: 'stacks', orbitalWorks: 'stacks',
    powerStation: 'stacks', forge: 'stacks',
    farm: 'dome', biosphere: 'dome', housing: 'dome', agricultureDome: 'dome',
    shieldDome: 'shield', shieldGenerator: 'shield',
    shipyard: 'gantry', market: 'gantry', tradeHub: 'gantry',
    defense: 'turret', battery: 'turret', heavyTurret: 'turret',
    flakBattery: 'turret', antiCapital: 'turret', bastion: 'turret',
    bunker: 'turret', commandFortress: 'turret', barracks: 'turret',
    citadel: 'turret',
    precursor_archive: 'archive', embassy: 'civic', consulate: 'civic',
    diplomaticQuarter: 'civic', commsHub: 'ring', commsRelay: 'ring',
    extractor: 'extractor', concord: 'ring', warpgate: 'ring'
  };
  const DISTRICT_GLYPH = {
    lab: '✧', foundry: '⚙', farm: '♧', shipyard: '⌑', barracks: '⚔',
    defense: '▦', sensorArray: '◉', housing: '▥', market: '₡',
    refinery: '⛏', dataCenter: '⌘', academy: '♜', biosphere: '♧',
    tradeHub: '⇄', orbitalWorks: '⚒', embassy: '⚖', intelligence: '◈',
    shieldDome: '⬡', shieldGenerator: '⬡', bunker: '▦',
    commandFortress: '♜', precursor_archive: '⌘'
  };
  function districtArt(id) {
    const kind = DISTRICT_KIND[id] || 'civic';
    return { id: id || 'civic', kind, color: BUILDING[id] || '#8fc8d9',
      glyph: DISTRICT_GLYPH[id] || '◆',
      height: { spire: 1.25, stacks: .95, dome: .62, gantry: .8, turret: .7,
        ring: .55, archive: .9, civic: 1.0, shield: .66, extractor: .75 }[kind] };
  }

  const TIER_NAMES = ['', 'Orbital Space Station', 'Planetary Colony',
    'Planetary City', 'Metropolis', 'Megalopolis', 'Planetopia'];
  /* Sprawl extent = f(tier, pop, buildings), deterministic seeded.
     lightRadius/sprawlRadius in hex units; rings = orbital ring segments. */
  function cityTierArt(tier, pop, buildingCount, territoryRadius) {
    const t = clamp(Math.round(Number(tier) || 1), 1, 6);
    const pp = Math.max(1, Number(pop) || 1), bc = Math.max(0, Number(buildingCount) || 0);
    const terr = clamp(Number(territoryRadius) || 1, 1, 3);
    const sprawlCells = t === 1 ? 0 : [0, 0, 2, 5, 9, 14, 20][t] + Math.min(3, Math.floor(bc / 3));
    const lightRadius = Math.min(terr + .35, [.55, .95, 1.35, 1.95, 2.6, 3.3][t - 1] + Math.min(.25, pp * .012));
    const rings = t === 1 ? [{ rx: .72, ry: .3, arc: 6.29 }]
      : t === 2 ? []
      : t === 3 ? [{ rx: .95, ry: .38, arc: 3.6 }]
      : t === 4 ? [{ rx: 1.05, ry: .42, arc: 6.29 }]
      : t === 5 ? [{ rx: 1.1, ry: .44, arc: 6.29 }, { rx: 1.38, ry: .55, arc: 4.4 }]
      : [{ rx: 1.15, ry: .46, arc: 6.29 }, { rx: 1.5, ry: .6, arc: 6.29 }, { rx: 1.82, ry: .72, arc: 4.8 }];
    return { tier: t, name: TIER_NAMES[t], sprawlCells,
      sprawlRadius: Math.min(terr, [0, 0, 1, 1, 2, 3, 3][t]),
      lightRadius, rings,
      skyline: Math.min([4, 7, 10, 13, 16, 18][t - 1], 2 + t + Math.floor(pp / 3) + bc),
      domeScale: [.34, .46, .52, .58, .64, .72][t - 1],
      lightCount: [5, 10, 18, 30, 46, 68][t - 1] + Math.min(12, pp),
      beacon: t >= 5, jewel: t >= 6, station: t === 1,
      pips: '●'.repeat(t) + '○'.repeat(6 - t) };
  }

  const hexDist = (aq, ar, bq, br) =>
    Math.max(Math.abs(aq - bq), Math.abs(ar - br), Math.abs(aq + ar - bq - br));

  /* Real district sites first (exact hexes), then seeded sprawl filler
     (habitat/light spill, alpha falls with distance) spreading to
     neighbouring hexes as tier rises. Filler never claims a district. */
  function sprawlCells(colony) {
    const c = colony || {}, q = Number(c.q) || 0, r = Number(c.r) || 0;
    const art = cityTierArt(c.tier, c.pop, (c.buildings || []).length, c.territoryRadius);
    const sites = (c.buildingSites || []).filter(x => x && x.q != null)
      .map(x => ({ q: x.q, r: x.r, id: x.id, level: x.level || 1, real: true, dist: hexDist(q, r, x.q, x.r) }));
    const taken = new Set([q + ',' + r, ...sites.map(x => x.q + ',' + x.r)]);
    const cand = [];
    const R = art.sprawlRadius;
    for (let dq = -R; dq <= R; dq++) for (let dr = -R; dr <= R; dr++) {
      const d = hexDist(0, 0, dq, dr);
      if (!d || d > R || taken.has((q + dq) + ',' + (r + dr))) continue;
      cand.push({ q: q + dq, r: r + dr, dist: d, seed: hash(q + dq * 7, r + dr * 13) });
    }
    cand.sort((a, b) => a.dist - b.dist || a.seed - b.seed);
    const fillerKinds = ['housing', 'market', 'powerStation', 'housing', 'biosphere'];
    const filler = cand.slice(0, art.sprawlCells).map((x, i) => ({
      q: x.q, r: x.r, dist: x.dist, real: false, level: 1,
      id: fillerKinds[Math.floor(x.seed * fillerKinds.length) % fillerKinds.length],
      alpha: Math.max(.22, .62 - x.dist * .14), seed: x.seed, i }));
    return { art, sites, filler, cells: sites.concat(filler) };
  }

  /* Seeded city light field: denser/brighter toward the core. dx/dy in
     hex-size units. Baked subset = static field; live subset twinkles. */
  function cityLights(colony, count) {
    const c = colony || {}, art = cityTierArt(c.tier, c.pop, (c.buildings || []).length, c.territoryRadius);
    const n = Math.max(0, Math.min(count == null ? art.lightCount : count, 90));
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = hash((c.q || 0) + i * 3, (c.r || 0) - i) * 6.283;
      const d = Math.pow(hash(i + 11, (c.q || 0) + (c.r || 0)), .62) * art.lightRadius;
      out.push({ dx: Math.cos(a) * d * .92, dy: Math.sin(a) * d * .72,
        rad: .018 + hash(i, 7) * .03, phase: hash(i * 5, 3) * 6.283,
        warm: hash(i, 19) > .38, alpha: .35 + .6 * (1 - d / Math.max(.01, art.lightRadius)) });
    }
    return out;
  }

  /* Traffic specks on orbital/sprawl lanes. Reduced motion = parked. */
  function trafficSpecks(colony, count, t, reduced) {
    const c = colony || {}, art = cityTierArt(c.tier, c.pop, (c.buildings || []).length, c.territoryRadius);
    const n = Math.max(0, Math.min(count || 0, 8)), out = [], tt = reduced ? 0 : (Number(t) || 0);
    for (let i = 0; i < n; i++) {
      const lane = art.rings.length ? art.rings[i % art.rings.length] : { rx: .8, ry: .34 };
      const a = hash((c.q || 0) + i, (c.r || 0)) * 6.283 + tt * (.25 + hash(i, 4) * .3) * (i % 2 ? -1 : 1);
      out.push({ dx: Math.cos(a) * lane.rx, dy: Math.sin(a) * lane.ry - .08,
        rad: .022 + hash(i, 9) * .018, warm: i % 3 !== 0 });
    }
    return out;
  }

  /* City banner: name + tier pips + production (queue % wins, else net
     output). One string TV label manager and phone banner both render. */
  function cityBanner(colony) {
    const c = colony || {}, art = cityTierArt(c.tier, c.pop, (c.buildings || []).length, c.territoryRadius);
    let prod = '';
    const q0 = (c.queue || [])[0];
    if (q0) prod = '⚙' + Math.round(clamp((q0.progress || 0) / Math.max(1, q0.required || 1), 0, 1) * 100) + '%';
    else {
      const sum = Object.entries(c.production || {})
        .filter(([k, v]) => k !== 'deposits' && Number(v) > 0)
        .reduce((n, [, v]) => n + Number(v), 0);
      if (sum) prod = '⬢+' + Math.round(sum);
    }
    const name = String(c.name || 'COLONY').toUpperCase();
    return { name, pips: art.pips, prod, tier: art.tier,
      text: name + ' ' + art.pips + (prod ? ' ' + prod : '') };
  }

  /* District silhouette on any 2D context. s = hex size px. opts:
     {level, alpha, ghost (planner preview), seedQ, seedR, glow} */
  function drawDistrict(g, x, y, s, id, opts) {
    const o = opts || {}, d = districtArt(id), col = d.color;
    const u = s * .46 * (1 + Math.min(4, Math.max(0, (o.level || 1) - 1)) * .07);
    g.save(); g.translate(x, y);
    g.globalAlpha = o.alpha == null ? 1 : o.alpha;
    if (o.ghost) { hexPath(g, 0, 0, s * .92); g.fillStyle = col + '2e'; g.fill();
      g.strokeStyle = col; g.lineWidth = Math.max(1.5, s * .05); g.setLineDash([s * .16, s * .11]); g.stroke(); g.setLineDash([]); }
    g.fillStyle = 'rgba(2,6,14,.55)'; g.beginPath(); g.ellipse(u * .12, u * .52, u * .95, u * .26, 0, 0, 7); g.fill();
    g.strokeStyle = col; g.fillStyle = shade(col, .55); g.lineWidth = Math.max(1, s * .035);
    if (o.glow) { g.shadowColor = col; g.shadowBlur = s * .16; }
    const base = u * .5, h = u * d.height;
    if (d.kind === 'spire') {
      g.beginPath(); g.moveTo(-u * .3, base); g.lineTo(-u * .1, base - h); g.lineTo(u * .1, base - h); g.lineTo(u * .3, base); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(0, base - h); g.lineTo(0, base - h - u * .34); g.stroke();
      g.fillStyle = '#eafaff'; g.beginPath(); g.arc(0, base - h - u * .4, Math.max(1.2, u * .09), 0, 7); g.fill();
    } else if (d.kind === 'stacks') {
      [-.52, -.05, .42].forEach((fx, i) => { const sh = h * (.72 + i * .16);
        g.fillRect(u * fx - u * .14, base - sh, u * .28, sh); g.strokeRect(u * fx - u * .14, base - sh, u * .28, sh);
        g.fillStyle = col; g.fillRect(u * fx - u * .14, base - sh, u * .28, u * .1); g.fillStyle = shade(col, .55); });
      g.fillStyle = 'rgba(220,240,255,.35)';
      [-.52, .42].forEach(fx => { g.beginPath(); g.arc(u * fx + u * .12, base - h - u * .18, u * .16, 0, 7); g.fill(); });
    } else if (d.kind === 'dome' || d.kind === 'shield') {
      g.beginPath(); g.arc(0, base, u * .72, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(-u * .72, base); g.lineTo(u * .72, base); g.stroke();
      for (const fx of [-.38, 0, .38]) { g.beginPath(); g.ellipse(0, base, u * .72 * Math.abs(fx || .06) + u * .05, u * .72, 0, Math.PI, 0); g.stroke(); }
      if (d.kind === 'shield') { g.setLineDash([u * .14, u * .1]); g.beginPath(); g.arc(0, base, u * .92, Math.PI * 1.05, -Math.PI * .05); g.stroke(); g.setLineDash([]); }
    } else if (d.kind === 'gantry') {
      g.strokeRect(-u * .68, base - h, u * 1.36, h);
      g.beginPath(); g.moveTo(-u * .68, base - h); g.lineTo(u * .68, base); g.moveTo(u * .68, base - h); g.lineTo(-u * .68, base); g.stroke();
      g.fillStyle = col; g.beginPath(); g.moveTo(-u * .42, base - h * .42); g.lineTo(u * .5, base - h * .55); g.lineTo(u * .34, base - h * .3); g.lineTo(-u * .3, base - h * .22); g.closePath(); g.fill();
    } else if (d.kind === 'turret') {
      g.beginPath(); g.moveTo(-u * .62, base); g.lineTo(-u * .4, base - h * .62); g.lineTo(u * .4, base - h * .62); g.lineTo(u * .62, base); g.closePath(); g.fill(); g.stroke();
      g.fillRect(-u * .2, base - h * .95, u * .4, h * .36); g.strokeRect(-u * .2, base - h * .95, u * .4, h * .36);
      g.lineWidth = Math.max(1.6, s * .07); g.beginPath(); g.moveTo(u * .1, base - h * .82); g.lineTo(u * .78, base - h * 1.12); g.stroke();
    } else if (d.kind === 'ring') {
      g.beginPath(); g.ellipse(0, base - h * .55, u * .8, u * .3, -.22, 0, 7); g.stroke();
      g.fillStyle = col; g.beginPath(); g.arc(0, base - h * .55, u * .2, 0, 7); g.fill();
      g.beginPath(); g.moveTo(0, base - h * .35); g.lineTo(0, base); g.stroke();
    } else if (d.kind === 'archive') {
      for (let i = 0; i < 3; i++) { const w = u * (1.3 - i * .36), yy = base - i * h * .3;
        g.fillRect(-w / 2, yy - h * .3, w, h * .3); g.strokeRect(-w / 2, yy - h * .3, w, h * .3); }
      g.fillStyle = '#eafaff'; g.beginPath(); g.arc(0, base - h - u * .12, Math.max(1.2, u * .11), 0, 7); g.fill();
    } else if (d.kind === 'extractor') {
      g.beginPath(); g.moveTo(-u * .55, base); g.lineTo(0, base - h); g.lineTo(u * .55, base); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(0, base - h); g.lineTo(0, base + u * .08); g.stroke();
      g.fillStyle = col; g.fillRect(-u * .3, base - h * .34, u * .6, u * .12);
    } else { /* civic twin towers + banner fin */
      g.fillRect(-u * .58, base - h * .78, u * .42, h * .78); g.strokeRect(-u * .58, base - h * .78, u * .42, h * .78);
      g.fillRect(u * .16, base - h, u * .42, h); g.strokeRect(u * .16, base - h, u * .42, h);
      g.fillStyle = col; g.beginPath(); g.moveTo(u * .37, base - h); g.lineTo(u * .78, base - h + u * .14); g.lineTo(u * .37, base - h + u * .28); g.closePath(); g.fill();
    }
    g.shadowBlur = 0;
    /* lit windows, seeded so bake and phone agree */
    g.fillStyle = 'rgba(234,250,255,.9)';
    const sq = o.seedQ || 0, sr = o.seedR || 0;
    for (let i = 0; i < 5; i++) {
      if (hash(sq + i, sr - i) < .3) continue;
      g.fillRect((hash(i, sq) - .5) * u * .9, base - h * (.18 + hash(sr, i) * .62),
        Math.max(1, s * .045), Math.max(1, s * .055));
    }
    g.restore();
    return d;
  }

  /* City core by tier. s = hex size px. opts {color, capital, time,
     reduced, fancy, alpha, effPx}. Orbital rings + dome/skyline/beacon. */
  function drawCityCore(g, x, y, s, colony, opts) {
    const o = opts || {}, c = colony || {}, col = o.color || '#63eaff';
    const art = cityTierArt(c.tier, c.pop, (c.buildings || []).length, c.territoryRadius);
    const tt = o.reduced ? 0 : (Number(o.time) || 0);
    g.save(); g.translate(x, y); g.globalAlpha = o.alpha == null ? 1 : o.alpha;
    /* light-field halo: high tiers read as a glowing node at galaxy zoom */
    const haloR = s * Math.max(.8, art.lightRadius * .72);
    const halo = g.createRadialGradient(0, 0, 0, 0, 0, haloR);
    halo.addColorStop(0, withHexAlpha(col, art.jewel ? '66' : art.tier >= 4 ? '4d' : '30'));
    halo.addColorStop(1, withHexAlpha(col, '00'));
    g.fillStyle = halo; g.beginPath(); g.arc(0, 0, haloR, 0, 7); g.fill();
    /* orbital rings (behind core), slow rotation unless reduced motion */
    art.rings.forEach((ring, i) => {
      g.save(); g.rotate(-.22 + (o.fancy ? tt * .05 * (i % 2 ? -1 : 1) : 0));
      g.strokeStyle = art.jewel ? '#ffd166' : col; g.globalAlpha = (o.alpha == null ? 1 : o.alpha) * (.55 + i * .12);
      g.lineWidth = Math.max(1, s * .045);
      g.beginPath(); g.ellipse(0, -s * .06, s * ring.rx, s * ring.ry, 0, 0, ring.arc); g.stroke();
      g.restore();
    });
    g.globalAlpha = o.alpha == null ? 1 : o.alpha;
    if (art.station) {
      /* Tier 1: orbital station ring + docking lights + single dome */
      g.fillStyle = '#d9f4ff'; g.fillRect(-s * .16, -s * .3, s * .32, s * .3);
      g.strokeStyle = col; g.strokeRect(-s * .16, -s * .3, s * .32, s * .3);
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + (o.fancy ? tt * .3 : 0);
        g.fillStyle = i % 2 ? '#ffd166' : '#eafaff';
        g.beginPath(); g.arc(Math.cos(a) * s * .72, -s * .06 + Math.sin(a) * s * .3, Math.max(1, s * .045), 0, 7); g.fill(); }
    }
    /* habitat dome cluster grows with tier */
    const domes = art.tier === 1 ? 1 : art.tier === 2 ? 3 : 2;
    for (let i = 0; i < domes; i++) {
      const dx = domes === 1 ? 0 : (i - (domes - 1) / 2) * s * .42;
      const dr = s * art.domeScale * (i === Math.floor(domes / 2) ? 1 : .68);
      const gr = g.createLinearGradient(dx, -dr, dx, s * .3);
      gr.addColorStop(0, '#e9fbff'); gr.addColorStop(1, shade(col, .45));
      g.fillStyle = gr; g.beginPath(); g.arc(dx, s * .14, dr, Math.PI, 0); g.closePath(); g.fill();
      g.strokeStyle = col; g.lineWidth = Math.max(1, s * .035); g.stroke();
    }
    /* skyline: seeded towers coloured by real buildings, taller each tier */
    const buildings = c.buildings || [];
    for (let i = 0; i < art.skyline; i++) {
      const bw = s * (.07 + hash(i, (c.q || 0) + (c.r || 0)) * .055);
      const bh = s * (.16 + hash(i + 7, c.r || 0) * .3) * (.55 + art.tier * .16);
      const bx = -s * .62 + (art.skyline === 1 ? s * .62 : i * s * 1.24 / (art.skyline - 1));
      const bc = buildings.length ? (BUILDING[buildings[i % buildings.length]] || '#8ad8ef') : '#8ad8ef';
      g.fillStyle = '#061522'; g.fillRect(bx - bw / 2 + 1, s * .5 - bh + 1, bw, bh);
      g.fillStyle = shade(bc, .8); g.fillRect(bx - bw / 2, s * .5 - bh, bw, bh);
      g.fillStyle = 'rgba(234,250,255,.92)';
      if (hash(i * 3, c.q || 0) > .35) g.fillRect(bx - bw * .22, s * .5 - bh * .72, Math.max(1, bw * .4), Math.max(1, s * .04));
    }
    if (art.beacon) { /* beacon spire, tiers 5-6 */
      g.strokeStyle = '#ffd166'; g.lineWidth = Math.max(1.4, s * .05);
      g.beginPath(); g.moveTo(0, s * .1); g.lineTo(0, -s * (art.jewel ? 1.05 : .85)); g.stroke();
      g.fillStyle = '#ffd166'; g.beginPath();
      g.arc(0, -s * (art.jewel ? 1.12 : .92), Math.max(1.6, s * .085), 0, 7); g.fill();
    }
    if (o.capital) { g.fillStyle = col; g.font = `${s * .5}px sans-serif`;
      g.textAlign = 'center'; g.fillText('★', 0, -s * .82); }
    g.restore();
    return art;
  }

  const api = {
    hash, PALETTE, FC, GLYPH, PCOL_STD, PCOL_CB, PCOL_3D,
    KCOL, PLANET_3D, TILE_FILL, TILE_3D, BUILDING, SHIPS, QUALITY,
    withHexAlpha, rgb, shade, clamp, hexPath,
    hexLineAlpha, galaxyTint, nebulaPuffs, ridgeRocks, systemDepth,
    borderBreath, driftOffset, fogAlpha, voidStar, blackHoleArt,
    hazardArt, territoryWash,
    DISTRICT_KIND, DISTRICT_GLYPH, districtArt, TIER_NAMES, cityTierArt,
    hexDist, sprawlCells, cityLights, trafficSpecks, cityBanner,
    drawDistrict, drawCityCore
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SFArt = api;
})();
